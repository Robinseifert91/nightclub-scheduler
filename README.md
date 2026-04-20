# 089 Planner

Produktionsreife Web-Anwendung zur halbautomatischen Dienstplanerstellung für Bar-Personal in München.

## Tech Stack

- **Frontend**: Next.js 14 (App Router) · TypeScript · Tailwind CSS
- **Backend**: Node.js · Express · TypeScript
- **Datenbank**: PostgreSQL · Prisma ORM
- **Auth**: JWT · Rollenbasiert (Admin / Mitarbeiter)

---

## Schnellstart

### Voraussetzungen

- Node.js 18+
- PostgreSQL (lokal oder Docker)
- npm oder yarn

---

## Setup (Schritt für Schritt)

### 1. Repository / Projekt vorbereiten

```bash
cd nightclub-scheduler
```

### 2. PostgreSQL starten (mit Docker – optional)

```bash
docker run --name nc-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=nightclub_scheduler \
  -p 5432:5432 \
  -d postgres:15
```

Oder nutze eine lokale PostgreSQL-Installation und erstelle die Datenbank manuell:
```sql
CREATE DATABASE nightclub_scheduler;
```

### 3. Backend einrichten

```bash
cd backend

# .env erstellen
cp .env.example .env
# DATABASE_URL anpassen falls nötig

# Abhängigkeiten installieren
npm install

# Prisma Client generieren
npm run db:generate

# Datenbankschema migrieren
npm run db:migrate

# Beispieldaten einspielen
npm run db:seed

# Backend starten (Port 4000)
npm run dev
```

### 4. Frontend einrichten

```bash
cd ../frontend

# .env.local erstellen
cp .env.local.example .env.local

# Abhängigkeiten installieren
npm install

# Frontend starten (Port 3000)
npm run dev
```

### 5. App öffnen

Öffne **http://localhost:3000** im Browser.

**Demo-Zugänge nach dem Seed:**

| Rolle       | E-Mail             | Passwort  |
|-------------|-------------------|-----------|
| Admin       | admin@club.de     | admin123  |
| Mitarbeiter | anna@club.de      | pass123   |
| Mitarbeiter | ben@club.de       | pass123   |
| (alle MA)   | *@club.de         | pass123   |

---

## Projektstruktur

```
nightclub-scheduler/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # Datenbankschema
│   │   └── seed.ts              # Beispieldaten
│   ├── src/
│   │   ├── controllers/         # Request-Handler
│   │   │   ├── auth.controller.ts
│   │   │   ├── availability.controller.ts
│   │   │   ├── schedule.controller.ts
│   │   │   ├── swap.controller.ts
│   │   │   └── user.controller.ts
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts   # JWT-Validierung
│   │   │   └── role.middleware.ts   # Admin/Employee Guard
│   │   ├── routes/              # Express-Router
│   │   ├── services/
│   │   │   ├── scheduler.service.ts  # Planungsalgorithmus
│   │   │   ├── fairness.service.ts   # Fairness-Logik
│   │   │   └── export.service.ts     # PDF/Excel-Export
│   │   ├── lib/prisma.ts        # Prisma-Client
│   │   └── index.ts             # Express-Server
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
│
└── frontend/
    ├── app/
    │   ├── (auth)/login/        # Login-Seite
    │   ├── (employee)/          # Mitarbeiter-Bereich
    │   │   ├── calendar/        # Meine Schichten
    │   │   ├── availability/    # Verfügbarkeit eintragen
    │   │   └── swap/            # Schichttausch
    │   ├── admin/               # Admin-Bereich
    │   │   ├── dashboard/       # Übersicht & Stats
    │   │   ├── schedule/        # Dienstplan-Editor
    │   │   └── employees/       # Mitarbeiterverwaltung
    │   ├── layout.tsx
    │   └── page.tsx
    ├── components/
    │   ├── layout/Navbar.tsx    # Navigation (Desktop + Mobile)
    │   ├── schedule/
    │   │   └── ConflictPanel.tsx
    │   └── ui/                  # Button, Badge, Modal, Spinner
    ├── hooks/useAuth.ts         # Auth-Hook
    ├── lib/
    │   ├── api.ts               # API-Client
    │   └── utils.ts             # Hilfsfunktionen
    └── types/index.ts           # TypeScript-Typen
```

---

## API-Dokumentation

### Auth
| Method | Endpoint              | Beschreibung          |
|--------|-----------------------|-----------------------|
| POST   | /api/auth/login       | Anmelden              |
| GET    | /api/auth/me          | Eigenes Profil        |
| PUT    | /api/auth/change-password | Passwort ändern   |

### Benutzer (Admin)
| Method | Endpoint              | Beschreibung          |
|--------|-----------------------|-----------------------|
| GET    | /api/users            | Alle Mitarbeiter      |
| POST   | /api/users            | Mitarbeiter anlegen   |
| PUT    | /api/users/:id        | Mitarbeiter bearbeiten|
| DELETE | /api/users/:id        | Mitarbeiter deaktivieren |
| GET    | /api/users/positions  | Positionen abrufen    |

### Verfügbarkeit
| Method | Endpoint                       | Beschreibung              |
|--------|--------------------------------|---------------------------|
| GET    | /api/availability              | Eigene Verfügbarkeiten    |
| POST   | /api/availability              | Verfügbarkeit setzen      |
| POST   | /api/availability/bulk         | Mehrere auf einmal        |
| GET    | /api/availability/week/:date   | Wochenübersicht (Admin)   |

### Dienstpläne
| Method | Endpoint                      | Beschreibung              |
|--------|-------------------------------|---------------------------|
| GET    | /api/schedules                | Alle Pläne                |
| POST   | /api/schedules                | Plan erstellen            |
| GET    | /api/schedules/:id            | Plan-Details + Konflikte  |
| POST   | /api/schedules/:id/generate   | Auto-Generieren           |
| PUT    | /api/schedules/:id/publish    | Veröffentlichen           |
| GET    | /api/schedules/:id/export/excel | Excel-Export            |
| GET    | /api/schedules/:id/export/pdf   | PDF-Export              |
| GET    | /api/schedules/dashboard      | Dashboard-Stats           |

### Schichttausch
| Method | Endpoint              | Beschreibung          |
|--------|-----------------------|-----------------------|
| GET    | /api/swaps            | Alle Tauschanfragen   |
| POST   | /api/swaps            | Anfrage stellen       |
| PUT    | /api/swaps/:id/approve | Genehmigen (Admin)   |
| PUT    | /api/swaps/:id/reject  | Ablehnen (Admin)     |

---

## Planungsalgorithmus

Der Algorithmus (`scheduler.service.ts`) verwendet ein score-basiertes Matching:

### Score-Berechnung (0–85 Punkte max.)

| Kriterium          | Punkte | Beschreibung                                    |
|--------------------|--------|-------------------------------------------------|
| PREFERRED          | +40    | Mitarbeiter hat "Bevorzugt" für diesen Tag      |
| AVAILABLE          | +20    | Mitarbeiter ist verfügbar                       |
| UNAVAILABLE        | —      | Hartes Ausschlusskriterium (wird übersprungen)  |
| Wunschposition     | +10    | Eingetragene Position stimmt mit Slot überein   |
| Fairness-Bonus     | 0–20   | Weniger historische Schichten = höherer Score   |
| Wunschpartner      | +15    | Bevorzugter Partner bereits in der Schicht      |

### Ablauf

1. Lade alle Mitarbeiter mit Positionen und Fairness-Stats
2. Lade Verfügbarkeiten für die Woche
3. Für jede Schicht → für jeden Positions-Slot:
   - Berechne Scores für alle eligible Mitarbeiter
   - Sortiere absteigend nach Score
   - Weise die Top-Kandidaten zu (bis `required` erfüllt)
4. Erkenne Konflikte (Unterbesetzung, Regelverstoß)
5. Berechne Qualitätsscore (0–100%)
6. Aktualisiere Fairness-Stats

### Fairness-Logik

- Mitarbeiter mit weniger historischen Schichten bekommen höhere Scores
- Intra-Woche: Wer bereits in frühere Schichten derselben Woche eingeteilt wurde, bekommt malus
- Wochenend-Schichten werden separat gezählt
- Nach der Generierung werden `FairnessStats` aktualisiert

---

## Farblogik

| Farbe  | Bedeutung                |
|--------|--------------------------|
| Grün   | OK, vollständig besetzt  |
| Gelb   | Warnung, überbesetzt     |
| Rot    | Fehler, unterbesetzt     |

---

## Produktion

```bash
# Backend bauen
cd backend && npm run build && npm start

# Frontend bauen
cd frontend && npm run build && npm start
```

**Umgebungsvariablen für Produktion:**
- `DATABASE_URL`: PostgreSQL Connection String
- `JWT_SECRET`: Sicherer, langer zufälliger String
- `NODE_ENV=production`
- `FRONTEND_URL`: Deine Frontend-Domain
- `NEXT_PUBLIC_API_URL`: Deine Backend-Domain

---

## Features

### Mitarbeiter
- [x] Login / Logout
- [x] Meine Schichten (Kalender)
- [x] Verfügbarkeit setzen (AVAILABLE / UNAVAILABLE / PREFERRED)
- [x] Wunschposition pro Tag
- [x] Schichttausch-Anfragen stellen
- [x] Status-Übersicht für Tauschanfragen

### Admin
- [x] Dashboard mit Kennzahlen
- [x] Dienstplan-Editor (Excel-ähnliches Grid)
- [x] Drag & Drop Schichtzuweisung
- [x] Automatische Plan-Generierung
- [x] Konflikt-Erkennung (Unterbesetzung, Überbesetzung, Regelverstöße)
- [x] Bewertungsscore für Plan (0–100%)
- [x] Mitarbeiter-Verwaltung
- [x] Tauschanfragen genehmigen / ablehnen
- [x] PDF-Export
- [x] Excel-Export
- [x] Fairness-Statistiken
- [x] Plan veröffentlichen

---

Erstellt mit Next.js 14, Express, PostgreSQL & Prisma.
