# Small Business Website (Node.js + Express)

Features: business homepage, contact form, sign up / log in (bcrypt + JWT in httpOnly cookie),
user dashboard, admin panel (manage users, read contact messages).
**The first account to sign up becomes the admin.**

## Run
    npm install
    npm start
Open http://localhost:3000

## Before going live
- Set a strong secret: `JWT_SECRET=your-long-random-string npm start`
- Set `NODE_ENV=production` and serve over HTTPS.
- data.json is a simple file database; move to SQLite/Postgres/MongoDB for heavy traffic.
- Edit the business name, services and text in public/index.html.

## Structure
    server.js         backend (API, auth, admin routes)
    public/index.html page markup
    public/style.css  styles
    public/app.js     frontend logic
