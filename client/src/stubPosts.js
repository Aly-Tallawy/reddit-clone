// STUB: replace with Member 3's real community posts API when it is merged.
// The field names match what file 05 asks Member 3 for, so the swap is small.

const STUB_POSTS = [
  { _id: "stub1", title: "Welcome to the community", author: "stub_user", score: 128, createdAt: "2026-11-24T09:00:00.000Z" },
  { _id: "stub2", title: "Rules: be kind, stay on topic", author: "stub_mod", score: 64, createdAt: "2026-11-25T11:30:00.000Z" },
  { _id: "stub3", title: "What are you working on this week?", author: "stub_user", score: 12, createdAt: "2026-11-26T18:45:00.000Z" },
  { _id: "stub4", title: "Photo thread", author: "stub_photographer", score: 97, createdAt: "2026-11-27T08:15:00.000Z" },
  { _id: "stub5", title: "Question about the project deadline", author: "stub_student", score: 3, createdAt: "2026-11-28T14:05:00.000Z" },
  { _id: "stub6", title: "Weekly round-up", author: "stub_mod", score: 45, createdAt: "2026-11-29T07:20:00.000Z" },
  { _id: "stub7", title: "Newest post of all", author: "stub_user", score: 1, createdAt: "2026-11-30T06:10:00.000Z" },
];

// STUB: pretends to be Member 3's API, including sorting and paging.
export function fetchStubPosts({ sort = "new", page = 1, pageSize = 3 }) {
  const sorted = [...STUB_POSTS].sort((a, b) =>
    sort === "top"
      ? b.score - a.score
      : new Date(b.createdAt) - new Date(a.createdAt),
  );

  const start = (page - 1) * pageSize;
  return Promise.resolve({
    posts: sorted.slice(start, start + pageSize),
    hasMore: start + pageSize < sorted.length,
  });
}