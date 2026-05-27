import { BadGatewayException, Injectable } from '@nestjs/common';

type AgentMode = 'explain_schema' | 'draft_sql' | 'debug_query';

type AgentRunPayload = {
  mode: AgentMode;
  question: string;
  context?: Record<string, unknown>;
};

@Injectable()
export class AgentService {
  private readonly serviceUrl = process.env.LANGGRAPH_SERVICE_URL || 'http://127.0.0.1:8000';

  async run(payload: AgentRunPayload) {
    if (!payload.mode || !payload.question) {
      throw new BadGatewayException({
        success: false,
        data: null,
        message: 'agent 参数不完整',
      });
    }

    try {
      const response = await fetch(`${this.serviceUrl}/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || 'LangGraph 服务调用失败');
      }

      return {
        success: true,
        data,
        message: 'Agent 调用成功',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'LangGraph 服务不可用';
      throw new BadGatewayException({
        success: false,
        data: null,
        message: message || 'LangGraph 服务不可用',
      });
    }
  }

  async health() {
    try {
      const response = await fetch(`${this.serviceUrl}/health`);
      const data = await response.json().catch(() => null);
      return {
        success: response.ok,
        data,
        message: response.ok ? 'Agent 服务可用' : 'Agent 服务异常',
      };
    } catch {
      return {
        success: false,
        data: null,
        message: 'Agent 服务不可用',
      };
    }
  }
}
