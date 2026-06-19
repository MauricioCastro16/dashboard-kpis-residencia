# Dashboard

Base React + Node.js TypeScript lista para Vercel Serverless Functions.

## Stack

- React + TypeScript con Vite.
- Backend Node.js TypeScript en `api/*.ts`.
- Deploy serverless en Vercel.

## Desarrollo local

```bash
npm install
npm run dev
```

Para probar frontend y funciones serverless igual que en Vercel:

```bash
npm run dev:vercel
```

## Variables de entorno

Creá un archivo `.env` en la raíz tomando `.env.example` como referencia.

- Variables privadas del backend: sin prefijo, por ejemplo `API_SECRET`.
- Variables públicas del frontend: deben empezar con `VITE_`, por ejemplo `VITE_APP_NAME`.

No subas `.env` al repo. En producción, cargá esas mismas variables en Vercel desde Project Settings > Environment Variables o con la Vercel CLI.

## Deploy

```bash
npm run build
npm run deploy
```

Para producción:

```bash
npm run deploy:prod
```

## API de ejemplo

`GET /api/health` responde con un JSON simple para validar que la función serverless esté activa.
