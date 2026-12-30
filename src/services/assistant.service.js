import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';
import {
  chatWithGemini,
  selectPackageIdsWithGemini,
} from '../config/gemini.js';

const MAX_CANDIDATES = 40;
const MAX_RECOMMENDATIONS = 3;

export class AssistantError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readText(value, name, maxLength) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new AssistantError(
      400,
      name + ' must be text of 1 to ' + maxLength + ' characters.',
    );
  }
  return value.trim();
}

export function readRecommendationRequest(body) {
  const eventType = readText(body?.eventType, 'Event type', 80);
  const foodPreference = readText(body?.foodPreference, 'Food preference', 300);
  const guestCount = body?.guestCount;
  const budget = body?.budget;

  if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 10000) {
    throw new AssistantError(
      400,
      'Guest count must be a whole number between 1 and 10000.',
    );
  }
  if (
    typeof budget !== 'number' ||
    !Number.isFinite(budget) ||
    budget <= 0 ||
    budget > 1000000000000
  ) {
    throw new AssistantError(400, 'Budget must be a positive number in BDT.');
  }

  return { eventType, guestCount, budget, foodPreference };
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function searchWords(request) {
  const words =
    (request.eventType + ' ' + request.foodPreference).match(
      /[\p{L}\p{M}\p{N}]+/gu,
    ) || [];
  return [...new Set(words.filter(word => word.length >= 3))].slice(0, 10);
}

function textSearch(words) {
  const pattern = words.map(escapeRegex).join('|');
  const match = { $regex: pattern, $options: 'i' };
  return [
    { name: match },
    { description: match },
    { categoryName: match },
    { 'menuItems.name': match },
    { 'menuItems.category': match },
    { 'menuItems.description': match },
    { additionalInfo: match },
  ];
}

function packageProjection() {
  return {
    name: 1,
    description: 1,
    categoryName: 1,
    pricePerPerson: 1,
    minimumGuests: 1,
    menuItems: 1,
    additionalInfo: 1,
  };
}

async function activeCategoryIds(database) {
  const categories = await database
    .collection(COLLECTIONS.categories)
    .find({ active: true }, { projection: { _id: 1 } })
    .toArray();
  return categories.map(category => category._id);
}

function packageFilter(request, categoryIds) {
  return {
    status: 'published',
    categoryId: { $in: categoryIds },
    minimumGuests: { $gte: 1, $lte: request.guestCount },
    pricePerPerson: { $gt: 0, $lte: request.budget / request.guestCount },
  };
}

function fitsRequest(item, request) {
  const total = Number((item.pricePerPerson * request.guestCount).toFixed(2));
  return (
    Number.isFinite(item.pricePerPerson) &&
    item.pricePerPerson > 0 &&
    Number.isInteger(item.minimumGuests) &&
    item.minimumGuests >= 1 &&
    item.minimumGuests <= request.guestCount &&
    total <= request.budget
  );
}

async function findCandidates(database, request, categoryIds) {
  const packages = database.collection(COLLECTIONS.packages);
  const filter = packageFilter(request, categoryIds);
  const words = searchWords(request);

  async function findFirst(query) {
    return packages
      .find(query, { projection: packageProjection() })
      .sort({ pricePerPerson: 1, _id: 1 })
      .limit(MAX_CANDIDATES)
      .toArray();
  }

  const matching = words.length
    ? await findFirst({ ...filter, $or: textSearch(words) })
    : [];
  const affordable =
    matching.length < MAX_CANDIDATES ? await findFirst(filter) : [];
  const unique = new Map();
  for (const item of [...matching, ...affordable]) {
    if (fitsRequest(item, request)) unique.set(item._id.toString(), item);
    if (unique.size === MAX_CANDIDATES) break;
  }
  return [...unique.values()];
}

function promptPackage(item) {
  return {
    id: item._id.toString(),
    name: item.name,
    description: String(item.description || '').slice(0, 600),
    category: item.categoryName,
    pricePerPerson: item.pricePerPerson,
    minimumGuests: item.minimumGuests,
    menuItems: (Array.isArray(item.menuItems) ? item.menuItems : [])
      .slice(0, 20)
      .map(menu => ({ name: menu.name, category: menu.category })),
    additionalInfo: String(item.additionalInfo || '').slice(0, 400),
  };
}

function recommendation(item, request) {
  return {
    packageId: item._id.toString(),
    name: item.name,
    pricePerPerson: item.pricePerPerson,
    estimatedTotal: Number(
      (item.pricePerPerson * request.guestCount).toFixed(2),
    ),
    currency: 'BDT',
  };
}

function noRecommendations(message) {
  return { message, recommendations: [] };
}

export async function recommendPackages(
  database,
  env,
  request,
  selectIds = selectPackageIdsWithGemini,
) {
  const categoryIds = await activeCategoryIds(database);
  if (!categoryIds.length)
    return noRecommendations('No active catering categories are available.');

  const candidates = await findCandidates(database, request, categoryIds);
  if (!candidates.length) {
    return noRecommendations(
      'No published packages fit this guest count and budget.',
    );
  }
  if (!env.geminiApiKey) {
    throw new AssistantError(
      503,
      'The assistant is not configured yet. Add the Gemini API key on the server.',
    );
  }

  let selectedIds;
  try {
    selectedIds = await selectIds(env, request, candidates.map(promptPackage));
    if (!Array.isArray(selectedIds)) throw new Error('Invalid selection.');
  } catch (error) {
    if (error.status === 429) {
      throw new AssistantError(
        503,
        'The AI provider is busy or its quota was reached. Try again later.',
      );
    }
    throw new AssistantError(
      502,
      'The AI provider could not return recommendations. Try again later.',
    );
  }

  const candidateIds = new Set(candidates.map(item => item._id.toString()));
  const ids = [
    ...new Set(
      selectedIds.filter(id => typeof id === 'string' && candidateIds.has(id)),
    ),
  ].slice(0, MAX_RECOMMENDATIONS);
  if (!ids.length)
    return noRecommendations(
      'No suitable package was found for these preferences.',
    );

  const currentCategories = await activeCategoryIds(database);
  const current = await database
    .collection(COLLECTIONS.packages)
    .find(
      {
        ...packageFilter(request, currentCategories),
        _id: { $in: ids.map(id => new ObjectId(id)) },
      },
      { projection: packageProjection() },
    )
    .toArray();
  const byId = new Map(
    current
      .filter(item => fitsRequest(item, request))
      .map(item => [item._id.toString(), item]),
  );
  const recommendations = ids
    .filter(id => byId.has(id))
    .map(id => recommendation(byId.get(id), request));

  if (!recommendations.length) {
    return noRecommendations(
      'These packages changed or are no longer available. Please try again.',
    );
  }
  return {
    message:
      'Recommendations use published packages. Event-date availability is not confirmed.',
    recommendations,
  };
}

export async function chatWithAssistant(database, env, body) {
  if (!env.geminiApiKey) {
    throw new AssistantError(
      503,
      'The assistant is not configured yet. Add the Gemini API key on the server.',
    );
  }

  const rawMessages =
    Array.isArray(body?.messages) && body.messages.length
      ? body.messages
      : typeof body?.message === 'string' && body.message.trim()
        ? [{ role: 'user', content: body.message.trim() }]
        : [];

  const messages = rawMessages
    .filter(
      m =>
        (m?.role === 'user' || m?.role === 'assistant') &&
        typeof m?.content === 'string' &&
        m.content.trim(),
    )
    .map(m => ({ role: m.role, content: m.content.trim().slice(0, 4000) }));

  if (!messages.length) {
    throw new AssistantError(400, 'Message is required.');
  }

  const categoryIds = await activeCategoryIds(database);
  const packages = categoryIds.length
    ? await database
        .collection(COLLECTIONS.packages)
        .find(
          { status: 'published', categoryId: { $in: categoryIds } },
          {
            projection: {
              name: 1,
              categoryName: 1,
              pricePerPerson: 1,
              minimumGuests: 1,
            },
          },
        )
        .limit(20)
        .toArray()
    : [];

  const catalogSummary = packages
    .map(
      p =>
        `- ${p.name} (${p.categoryName || 'General'}): ${p.pricePerPerson} BDT/person, min ${p.minimumGuests} guests`,
    )
    .join('\n');

  try {
    const reply = await chatWithGemini(env, {
      messages,
      context: body?.context ?? {},
      catalogSummary,
    });
    return { reply, recommendations: [] };
  } catch (error) {
    if (error?.status === 429) {
      throw new AssistantError(
        503,
        'The AI provider is busy or its quota was reached. Try again later.',
      );
    }
    throw new AssistantError(
      502,
      'The AI provider could not respond. Try again later.',
    );
  }
}
