from typing import Literal
from uuid import UUID
import phonenumbers
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from . import ai
from .auth import current_user, limit
from .config import settings
from .db import db

router = APIRouter(prefix="/api")


def norm(n: str | None) -> str | None:
    if not n or not n.strip():
        return None
    try:
        p = phonenumbers.parse(n.strip(), settings.default_region)
    except phonenumbers.NumberParseException:
        raise HTTPException(422, f"“{n}” is not a valid phone number")
    if not phonenumbers.is_valid_number(p):
        raise HTTPException(422, f"“{n}” is not a valid phone number")
    return phonenumbers.format_number(p, phonenumbers.PhoneNumberFormat.E164)


def shown(p) -> str:
    return {"sim1": p["sim1"], "sim2": p["sim2"] or p["sim1"], "custom": p["custom"] or p["sim1"]}[p["pick"]]


class ProfileIn(BaseModel):
    display_name: str = Field(min_length=1, max_length=40)
    emoji: str = Field(default="🙂", max_length=8)
    bio: str = Field(default="", max_length=80)
    sim1: str
    sim2: str | None = None
    custom: str | None = None
    pick: Literal["sim1", "sim2", "custom"] = "sim1"
    channel: Literal["wa", "call"] = "wa"


class PresenceIn(BaseModel):
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    visible: bool
    vibe: str = Field(default="", max_length=30)


class ConnectIn(BaseModel):
    target_id: UUID | None = None
    code: str | None = Field(default=None, max_length=20)


class RespondIn(BaseModel):
    accept: bool


class IceIn(BaseModel):
    name: str = Field(default="", max_length=40)
    vibe: str = Field(default="", max_length=30)
    context: str = Field(default="", max_length=120)


@router.get("/me")
async def get_me(uid: str = Depends(current_user)):
    row = await db().fetchrow("select * from profiles where user_id=$1", UUID(uid))
    return dict(row) if row else None


@router.put("/me")
async def put_me(body: ProfileIn, uid: str = Depends(current_user)):
    sim1, sim2, custom = norm(body.sim1), norm(body.sim2), norm(body.custom)
    if not sim1:
        raise HTTPException(422, "SIM 1 number is required")
    if body.pick == "sim2" and not sim2:
        raise HTTPException(422, "Add your SIM 2 number or pick another option")
    if body.pick == "custom" and not custom:
        raise HTTPException(422, "Add the custom number you want to share")
    row = await db().fetchrow(
        """insert into profiles (user_id, display_name, emoji, bio, sim1, sim2, custom, pick, channel)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           on conflict (user_id) do update set display_name=$2, emoji=$3, bio=$4, sim1=$5, sim2=$6,
             custom=$7, pick=$8, channel=$9, updated_at=now()
           returning *""",
        UUID(uid), body.display_name.strip(), body.emoji, body.bio.strip(), sim1, sim2, custom, body.pick, body.channel,
    )
    return dict(row)


@router.post("/me/rotate-code")
async def rotate_code(uid: str = Depends(current_user)):
    row = await db().fetchrow(
        "update profiles set share_code=substr(md5(random()::text||clock_timestamp()::text),1,10) where user_id=$1 returning share_code",
        UUID(uid),
    )
    if not row:
        raise HTTPException(404, "Create your card first")
    return {"share_code": row["share_code"]}


@router.delete("/me", status_code=204)
async def delete_me(uid: str = Depends(current_user)):
    await db().execute("delete from profiles where user_id=$1", UUID(uid))


@router.post("/presence", status_code=204)
async def set_presence(body: PresenceIn, uid: str = Depends(current_user)):
    if not await db().fetchval("select 1 from profiles where user_id=$1", UUID(uid)):
        raise HTTPException(400, "Create your card first")
    if body.visible and body.lat is not None and body.lng is not None:
        # Snap to a ~110 m grid so exact positions are never stored
        await db().execute(
            """insert into presence (user_id, geog, visible, vibe, updated_at)
               values ($1, ST_SetSRID(ST_MakePoint($3::float8,$2::float8),4326)::geography, true, $4, now())
               on conflict (user_id) do update set geog=excluded.geog, visible=true, vibe=excluded.vibe, updated_at=now()""",
            UUID(uid), round(body.lat, 3), round(body.lng, 3), body.vibe,
        )
    else:
        await db().execute(
            """insert into presence (user_id, visible, updated_at) values ($1,false,now())
               on conflict (user_id) do update set visible=false, geog=null, updated_at=now()""",
            UUID(uid),
        )


@router.get("/nearby")
async def nearby(lat: float, lng: float, radius: int = 300, uid: str = Depends(current_user)):
    radius = max(50, min(radius, 1000))
    rows = await db().fetch(
        """select p.user_id, p.display_name, p.emoji, p.bio, pr.vibe,
                  (round(ST_Distance(pr.geog, pt.g)/10)*10)::int as distance, c.status
           from presence pr
           join profiles p on p.user_id = pr.user_id
           cross join (select ST_SetSRID(ST_MakePoint($2::float8,$1::float8),4326)::geography as g) pt
           left join lateral (select status from connections c
                              where c.expires_at > now() and c.status <> 'declined'
                                and ((c.requester=$3 and c.target=p.user_id) or (c.target=$3 and c.requester=p.user_id))
                              order by created_at desc limit 1) c on true
           where pr.visible and pr.updated_at > now() - interval '20 minutes' and pr.user_id <> $3
             and ST_DWithin(pr.geog, pt.g, $4)
             and not exists (select 1 from blocks b where (b.blocker=$3 and b.blocked=p.user_id) or (b.blocker=p.user_id and b.blocked=$3))
           order by distance limit 30""",
        lat, lng, UUID(uid), radius,
    )
    return [dict(r) for r in rows]


@router.get("/code/{code}")
async def by_code(code: str, uid: str = Depends(current_user)):
    row = await db().fetchrow("select user_id, display_name, emoji, bio from profiles where share_code=$1", code)
    if not row:
        raise HTTPException(404, "This code is no longer valid")
    return {**dict(row), "is_me": str(row["user_id"]) == uid}


@router.post("/connections", status_code=201)
async def connect(body: ConnectIn, uid: str = Depends(current_user)):
    limit(uid, "connect", 15, 3600)
    me = await db().fetchrow("select * from profiles where user_id=$1", UUID(uid))
    if not me:
        raise HTTPException(400, "Create your card first")
    if body.code:
        t = await db().fetchval("select user_id from profiles where share_code=$1", body.code)
    else:
        t = body.target_id
    if not t:
        raise HTTPException(404, "Person not found")
    if str(t) == uid:
        raise HTTPException(400, "That’s you")
    if await db().fetchval(
        "select 1 from blocks where (blocker=$1 and blocked=$2) or (blocker=$2 and blocked=$1)", UUID(uid), t
    ):
        raise HTTPException(403, "You can’t connect with this person")
    if await db().fetchval(
        """select 1 from connections where expires_at>now() and status<>'declined'
           and ((requester=$1 and target=$2) or (requester=$2 and target=$1))""", UUID(uid), t,
    ):
        raise HTTPException(409, "You already have a request with this person")
    row = await db().fetchrow(
        "insert into connections (requester,target,requester_number,requester_channel) values ($1,$2,$3,$4) returning id, status",
        UUID(uid), t, shown(me), me["channel"],
    )
    return dict(row)


@router.get("/connections")
async def list_connections(uid: str = Depends(current_user)):
    rows = await db().fetch(
        """select c.*, o.user_id as oid, o.display_name, o.emoji, o.bio
           from connections c
           join profiles o on o.user_id = case when c.requester=$1 then c.target else c.requester end
           where (c.requester=$1 or c.target=$1) and c.expires_at>now() and c.status<>'declined'
           order by c.created_at desc""",
        UUID(uid),
    )
    out = []
    for r in rows:
        mine = str(r["requester"]) == uid
        acc = r["status"] == "accepted"
        out.append({
            "id": r["id"], "direction": "outgoing" if mine else "incoming", "status": r["status"],
            "other": {"id": r["oid"], "name": r["display_name"], "emoji": r["emoji"], "bio": r["bio"]},
            "number": (r["target_number"] if mine else r["requester_number"]) if acc else None,
            "channel": (r["target_channel"] if mine else r["requester_channel"]) if acc else None,
            "expires_at": r["expires_at"],
        })
    return out


@router.post("/connections/{cid}/respond")
async def respond(cid: UUID, body: RespondIn, uid: str = Depends(current_user)):
    me = await db().fetchrow("select * from profiles where user_id=$1", UUID(uid))
    if not me:
        raise HTTPException(400, "Create your card first")
    if body.accept:
        row = await db().fetchrow(
            """update connections set status='accepted', target_number=$3, target_channel=$4,
               responded_at=now(), expires_at=now()+interval '24 hours'
               where id=$1 and target=$2 and status='pending' and expires_at>now() returning id""",
            cid, UUID(uid), shown(me), me["channel"],
        )
    else:
        row = await db().fetchrow(
            "update connections set status='declined', responded_at=now() where id=$1 and target=$2 and status='pending' returning id",
            cid, UUID(uid),
        )
    if not row:
        raise HTTPException(404, "This request is no longer available")
    return {"ok": True}


@router.delete("/connections/{cid}", status_code=204)
async def remove(cid: UUID, uid: str = Depends(current_user)):
    await db().execute("delete from connections where id=$1 and (requester=$2 or target=$2)", cid, UUID(uid))


@router.post("/blocks/{other}", status_code=204)
async def block(other: UUID, uid: str = Depends(current_user)):
    await db().execute("insert into blocks values ($1,$2) on conflict do nothing", UUID(uid), other)
    await db().execute(
        "delete from connections where (requester=$1 and target=$2) or (requester=$2 and target=$1)", UUID(uid), other
    )


@router.post("/ai/icebreakers")
async def icebreakers(body: IceIn, uid: str = Depends(current_user)):
    limit(uid, "ai", 10)
    return {"suggestions": await ai.icebreakers(body.name, body.vibe, body.context)}
