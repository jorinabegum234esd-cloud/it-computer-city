# Student IT Link Hub
Tagline: "One Student, One Hub, All Links."
Platform where IT students create accounts, add favorite website links (any category, not only AI), organize into groups, share via one public URL.
- Registration (name/email/password), secure login/logout, private dashboard, edit profile, data separate/private.
- Dashboard: welcome, profile, total links/groups counters, Add New Link, Create New Group, Manage Links/Groups.
- Links: URL, custom title, description, category, edit/delete, reorder, auto favicon, open in new tab.
- Groups: name, description, custom icon, multiple links, edit/delete, public/private, unique shareable URL (e.g. /g/rahim-ai).
- Public profile URL /u/rahim; visitors need no account for public links.
- Bulk import: paste URLs one per line, detect, auto title/favicon, edit before saving.
- Design: modern, professional, responsive dashboard (spec truncated at this point; owner may send rest).
- Design: clean minimal, professional IT theme, blue/dark navy/white/light gray, responsive, rounded cards, easy navigation, clear typography, attractive public profile pages.
- Technical: modern frontend, reusable components, clean folders, GitHub-compatible, README with setup, env vars for secrets, no credentials in frontend. GitHub Pages alone can't do secure auth/DB: use Supabase or suitable backend. DB: Users, Profiles, Link Groups, Website Links. Users edit only their own data.
- Dev order: complete frontend with realistic sample data first, then auth+database. One app/database for all students, no per-student repos. Functional app, not static design.
