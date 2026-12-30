# CyberThreat Atlas implementation plan

Use React and TypeScript with Vite for a client-side interactive globe, and a Node 24 API serving the build. Built-in SQLite gives transactional relational storage without credentials or a second process. This targets one persistent host. Move to PostgreSQL before horizontal scaling. Three.js renders the Earth with a shared orthographic overlay for accessible fallback.

- [x] Foundation, schema and isolated fixtures
- [x] Globe, feed and playback
- [x] Scheduled ingestion and review
- [x] Explorer, search, profiles and analytics
- [x] Administration and transparency
- [x] Browser validation, security checks and deployment guide
