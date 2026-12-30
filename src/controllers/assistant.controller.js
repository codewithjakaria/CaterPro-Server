import {
  AssistantError,
  chatWithAssistant,
  readRecommendationRequest,
  recommendPackages,
} from '../services/assistant.service.js';

export function createRecommendations(database, env) {
  return async function getRecommendations(req, res, next) {
    try {
      const request = readRecommendationRequest(req.body);
      const result = await recommendPackages(database, env, request);
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof AssistantError) {
        return res.status(error.status).json({ message: error.message });
      }
      next(error);
    }
  };
}

export function createChat(database, env) {
  return async function getChatReply(req, res, next) {
    try {
      const result = await chatWithAssistant(database, env, req.body);
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof AssistantError) {
        return res.status(error.status).json({ message: error.message });
      }
      next(error);
    }
  };
}
