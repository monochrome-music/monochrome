const ASIAN = /[぀-ゟ゠-ヿ一-鿿㐀-䶿가-힯ᄀ-ᇿ㄰-㆏]/;

export const containsAsianText = (text: string | null | undefined): boolean => !!text && ASIAN.test(text);
