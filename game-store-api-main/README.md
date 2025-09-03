# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

# Realtime Friends (WebSocket) Setup

## Backend (WebSocket server)

```
cd server
npm i
npm start
```

- Runs on `ws://localhost:5000/ws` by default.

## Frontend config

Create `.env` in project root:

```
VITE_WS_URL=ws://localhost:5000/ws
```

Then run the app as usual:

```
npm run dev
```

Login with two different users in two browser windows. On Friends page, send a request by username; the other window should receive it instantly.
