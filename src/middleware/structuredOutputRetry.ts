import {
  createMiddleware,
  HumanMessage,
  MultipleStructuredOutputsError,
  StructuredOutputParsingError,
} from "langchain";

/**
 * Retries an invalid structured response inside the model node.
 *
 * Why not toolStrategy's built-in retry? When the FitReport tool call fails
 * validation, createAgent (langchain 1.6.11) returns `Command({ goto: "model_request" })`.
 * The model node also has a static edge to the after-model middleware, so the
 * graph forks: one branch re-calls the model while the other runs the
 * after-model hooks. Both branches then write `structuredResponse` in the same
 * step and LangGraph throws INVALID_CONCURRENT_GRAPH_UPDATE.
 *
 * So the response format sets `handleError: false` (parse errors throw), and
 * this middleware catches the error in `wrapModelCall` and calls the model
 * again with the error, without leaving the node. No Command, no fork.
 */
export function createStructuredOutputRetryMiddleware(maxRetries = 2) {
  return createMiddleware({
    name: "structuredOutputRetry",
    wrapModelCall: async (request, handler) => {
      let messages = request.messages;
      for (let attempt = 0; ; attempt++) {
        try {
          return await handler({ ...request, messages });
        } catch (error) {
          if (attempt >= maxRetries || !isStructuredOutputError(error)) throw error;
          messages = [
            ...messages,
            new HumanMessage(
              `Your structured response failed validation:\n${error.message}\n` +
                "Call the response tool exactly once more with arguments that match its schema.",
            ),
          ];
        }
      }
    },
  });
}

/** Parse failures from toolStrategy: schema validation or several response tool calls at once. */
function isStructuredOutputError(error: unknown): error is Error {
  return error instanceof StructuredOutputParsingError || error instanceof MultipleStructuredOutputsError;
}
