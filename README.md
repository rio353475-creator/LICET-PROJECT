[README.md](https://github.com/user-attachments/files/37045910/README.1.md)
# LICET X LEARN

**AI-powered student learning platform for LICET.**

[![Live Website](https://img.shields.io/badge/Live%20Website-Open%20App-blue?style=for-the-badge)](https://licet2010.ai.studio)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-black?style=for-the-badge&logo=github)](https://github.com/rio353475-creator/LICET-PROJECT)

## About

LICET X LEARN is a student-developed educational web application for Loyola-ICAM College of Engineering and Technology (LICET), Chennai. It aims to bring academic resources, AI-assisted learning and exam preparation together in one place.

## Live demo

Visit **[LICET X LEARN](https://licet2010.ai.studio)** to explore the application.

## Project goals

- Make academic study resources easier to access.
- Support exam preparation with AI-assisted learning.
- Provide a centralized student learning experience.

## Technology stack

- React and TypeScript
- Vite and Tailwind CSS
- Node.js and Express
- Google Gemini AI
- Firebase Authentication
- PostgreSQL and Drizzle ORM (optional database integration)
- PDF.js and Multer for PDF processing and uploads

## Getting started

### Prerequisites

- Node.js and npm
- Git
- A Gemini API key for AI features
- Firebase project configuration for authentication

### Installation

```bash
git clone https://github.com/rio353475-creator/LICET-PROJECT.git
cd LICET-PROJECT
npm install
```

Copy `.env.example` to `.env` and configure the required values:

```env
GEMINI_API_KEY=your_gemini_api_key
APP_URL=http://localhost:3000
ADMIN_EMAIL=
UPLOAD_DIR=./uploads
CONTACT_TEAM=LICET Student Study Collective
CONTACT_EMAIL=
CONTACT_PHONE=
SQL_HOST=
SQL_USER=
SQL_PASSWORD=
SQL_DB_NAME=
SQL_ADMIN_USER=
SQL_ADMIN_PASSWORD=
```

** gmail for main admin is master.124@gmail.com 
password is MASTER123**


Configure Firebase using `firebase-applet-config.json` for your own Firebase project and enable the authentication providers you intend to use. Set `ADMIN_EMAIL` to the intended administrator's email. The database settings are optional; the example configuration describes an in-memory fallback.

**Keep API keys, passwords and private credentials out of Git.** Do not commit your `.env` file. Set the correct `APP_URL` for your deployment.

### Run locally

```bash
npm run dev
```

Open the local address printed in the terminal.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build the frontend |
| `npm start` | Start the application server |
| `npm run preview` | Preview the frontend build |
| `npm run lint` | Run TypeScript checks |

## Repository structure

```text
LICET-PROJECT/
├── data/
├── public/assets/
├── server/
├── src/
├── .env.example
├── firebase-applet-config.json
├── package.json
├── server.ts
├── vite.config.ts
└── README.md
```

## Developer

**Rishi S** — Computer Science and Engineering, LICET

GitHub: [rio353475-creator](https://github.com/rio353475-creator)

## Disclaimer

This is a student-developed educational project. It is not an official college application unless authorized by the institution. AI-generated content may contain errors; verify it against course materials.

---

Made for LICET students.
