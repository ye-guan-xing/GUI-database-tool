import os
from typing import Any, Dict, Literal, Optional, TypedDict

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from langchain_openai import ChatOpenAI
from langgraph.graph import END, StateGraph
from pydantic import BaseModel

load_dotenv()


class AgentState(TypedDict, total=False):
    mode: str
    question: str
    context: Dict[str, Any]
    answer: str


class RunRequest(BaseModel):
    mode: Literal["explain_schema", "draft_sql", "debug_query"]
    question: str
    context: Optional[Dict[str, Any]] = None


def build_llm() -> ChatOpenAI:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
      raise HTTPException(status_code=500, detail={"success": False, "message": "缺少 OPENAI_API_KEY"})

    kwargs: Dict[str, Any] = {
        "api_key": api_key,
        "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
        "temperature": 0.2,
    }
    base_url = os.getenv("OPENAI_BASE_URL")
    if base_url:
        kwargs["base_url"] = base_url
    return ChatOpenAI(**kwargs)


def build_prompt(mode: str, question: str, context: Dict[str, Any]) -> str:
    context_text = context or {}
    mode_prompts = {
        "explain_schema": "你是一名数据库讲解老师。请用中文解释表结构、字段之间的关系、每个字段可能的用途，以及设计上需要注意的风险点。不要执行任何写操作，也不要假装已经连库验证。",
        "draft_sql": "你是一名 SQL 草拟助手。请用中文返回查询类或分析类 SQL 草稿，并逐段说明每段 SQL 的作用和思路。不要执行任何写操作，不要生成修改数据或删表删库的语句。",
        "debug_query": "你是一名 SQL 排错助手。请用中文分析报错原因、定位问题出现的位置，给出修复方向和更安全的写法。不要执行任何写操作，也不要假装已经运行过 SQL。",
    }
    return (
        f"{mode_prompts[mode]}\n"
        f"用户问题：{question}\n"
        f"上下文：{context_text}\n"
        "要求：\n"
        "1. 用中文回答。\n"
        "2. 不要假装已经执行数据库写操作。\n"
        "3. 如果需要 SQL，只给草稿或修复建议。\n"
    )


def run_agent(state: AgentState) -> AgentState:
    llm = build_llm()
    prompt = build_prompt(state["mode"], state["question"], state.get("context", {}))
    result = llm.invoke(prompt)
    return {"answer": result.content}


graph = StateGraph(AgentState)
graph.add_node("run_agent", run_agent)
graph.set_entry_point("run_agent")
graph.add_edge("run_agent", END)
agent = graph.compile()

app = FastAPI()


@app.get("/health")
def health():
    return {
        "success": True,
        "message": "ok",
        "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
    }


@app.post("/run")
def run(request: RunRequest):
    result = agent.invoke(
        {
            "mode": request.mode,
            "question": request.question,
            "context": request.context or {},
        }
    )
    return {
        "success": True,
        "mode": request.mode,
        "answer": result.get("answer", ""),
    }
