from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Agent, RoleName, User, utcnow
from ..schemas import AgentOut, AgentUpdate
from ..security import get_current_user, require_roles

router = APIRouter(tags=["agents"])


@router.get("/api/agents", response_model=list[AgentOut])
def list_agents(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Agent]:
    _ = user
    return db.query(Agent).order_by(Agent.name).all()


@router.get("/api/agents/{agent_id}", response_model=AgentOut)
def get_agent(
    agent_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Agent:
    _ = user
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


@router.patch("/api/agents/{agent_id}", response_model=AgentOut)
def update_agent(
    agent_id: str,
    body: AgentUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(RoleName.admin)),
) -> Agent:
    _ = user
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    agent.enabled = body.enabled
    agent.updated_at = utcnow()
    db.commit()
    db.refresh(agent)
    return agent
