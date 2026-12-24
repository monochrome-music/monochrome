export const VERSION: string =
    import.meta.env.VITE_APP_VERSION?.replace(/^v/, '') ?? import.meta.env.VITE_COMMIT_HASH ?? 'dev';
