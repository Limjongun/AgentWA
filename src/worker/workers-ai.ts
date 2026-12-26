import type { Ai, AiModels } from '@cloudflare/workers-types';
import { ApiError, type ApiEnv, type Workspace } from './api';
import { readReference, referenceMessages, type Candidate } from './draft-preview';

export const WORKERS_AI_MODEL = '@cf/google/gemma-4-26b-a4b-it';

export function workersAiForPreview(env: ApiEnv['Bindings'], workspace: Workspace) {
  if (workspace.id === env.WORKERS_AI_PREVIEW_WORKSPACE_ID && workspace.status === 'draft' && workspace.role === 'owner') {
    return env.AI;
  }
}

export async function chooseWorkersAiReference(ai: Pick<Ai, 'run'>, question: string, records: Candidate[]) {
  try {
    const input: AiModels[typeof WORKERS_AI_MODEL]['inputs'] = {
      messages: referenceMessages(question, records),
      response_format: { type: 'json_object' },
      chat_template_kwargs: { enable_thinking: false },
      temperature: 0,
      max_completion_tokens: 160,
      stream: false,
    };
    const response = await ai.run(WORKERS_AI_MODEL, input, { tags: ['agentwa-draft-preview'] });
    return readReference(response);
  } catch {
    throw new ApiError(503, 'workers_ai_unavailable', 'Workers AI sedang tidak dapat menjawab. Coba lagi nanti.');
  }
}
