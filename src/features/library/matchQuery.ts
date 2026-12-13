export const matchQuery = (query: string, ...fields: (string | null | undefined)[]): boolean => {
    const needle = query.trim().toLowerCase();
    return !needle || fields.some((field) => field?.toLowerCase().includes(needle));
};
