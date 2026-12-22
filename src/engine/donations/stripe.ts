const SCRIPT = 'https://js.stripe.com/endive/stripe.js';

interface ConfirmResult {
    type: 'success' | 'error';
    error?: { message?: string };
}

interface CheckoutActions {
    confirm: (options: { redirect: 'if_required' }) => Promise<ConfirmResult>;
}

interface LoadedActions {
    type?: 'success' | 'error';
    actions?: CheckoutActions;
    error?: { message?: string };
}

interface PaymentElement {
    mount: (target: HTMLElement) => void;
    unmount?: () => void;
    destroy?: () => void;
    on: (event: string, listener: (payload: { error?: { message?: string } }) => void) => void;
}

interface Checkout {
    createPaymentElement: (options?: unknown) => PaymentElement;
    loadActions: () => Promise<LoadedActions>;
}

interface StripeClient {
    initCheckoutElementsSdk: (options: unknown) => Checkout;
}

type StripeFactory = (key: string, options?: { locale?: string }) => StripeClient;

const factory = () => (window as { Stripe?: StripeFactory }).Stripe;

let loading: Promise<StripeFactory> | null = null;

const loadScript = (): Promise<StripeFactory> => {
    loading ??= new Promise<StripeFactory>((resolve, reject) => {
        const ready = factory();
        if (ready) return resolve(ready);
        const script = document.createElement('script');
        script.src = SCRIPT;
        script.async = true;
        script.onload = () => {
            const stripe = factory();
            if (stripe) resolve(stripe);
            else reject(new Error('Stripe did not load'));
        };
        script.onerror = () => {
            script.remove();
            reject(new Error('Stripe did not load'));
        };
        document.head.append(script);
    }).catch((error: unknown) => {
        loading = null;
        throw error;
    });
    return loading;
};

export const preloadStripe = (): void => void loadScript().catch(() => undefined);

const LOCALES: Record<string, string> = { 'zh-Hans': 'zh', 'zh-Hant': 'zh-TW' };
const SUPPORTED = new Set('ar de en es fr he id it ja ko lv pl pt-BR ro ru tr vi zh zh-TW'.split(' '));

const stripeLocale = (language: string): string => {
    const code = LOCALES[language] ?? language;
    return SUPPORTED.has(code) ? code : 'en';
};

const themeReader = (host: HTMLElement) => {
    const probe = document.createElement('span');
    host.append(probe);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const paint = (value: string) => {
        probe.style.color = value;
        if (!context) return;
        context.fillStyle = getComputedStyle(probe).color;
        context.fillRect(0, 0, 1, 1);
    };
    const channels = () => [...(context?.getImageData(0, 0, 1, 1).data ?? [0, 0, 0])].slice(0, 3);
    return {
        colour: (name: string): string => {
            context?.clearRect(0, 0, 1, 1);
            paint('var(--color-bg)');
            paint(`var(${name})`);
            return `#${channels()
                .map((part) => part.toString(16).padStart(2, '0'))
                .join('')}`;
        },
        length: (name: string): string => {
            probe.style.borderTopLeftRadius = `var(${name})`;
            return getComputedStyle(probe).borderTopLeftRadius;
        },
        font: getComputedStyle(host).fontFamily,
        done: () => probe.remove(),
    };
};

const isLight = (hex: string): boolean => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    return r * 0.299 + g * 0.587 + b * 0.114 > 140;
};

const appearance = (host: HTMLElement) => {
    const theme = themeReader(host);
    const surface = theme.colour('--color-surface');
    const field = theme.colour('--color-surface-2');
    const raised = theme.colour('--color-surface-3');
    const text = theme.colour('--color-fg');
    const muted = theme.colour('--color-muted');
    const danger = theme.colour('--color-danger');
    const radius = theme.length('--radius-md');
    const font = theme.font;
    theme.done();
    return {
        theme: isLight(surface) ? 'stripe' : 'night',
        variables: {
            colorPrimary: text,
            colorBackground: field,
            colorText: text,
            colorTextSecondary: muted,
            colorTextPlaceholder: muted,
            colorDanger: danger,
            borderRadius: radius,
            fontFamily: font,
            fontSizeBase: '15px',
        },
        rules: {
            '.Input': { border: '0', boxShadow: 'none', backgroundColor: field },
            '.Input:focus': { border: '0', boxShadow: 'none', outline: 'none', backgroundColor: raised },
            '.Input--invalid': { border: '0', boxShadow: 'none' },
            '.Tab': { border: '0', boxShadow: 'none', backgroundColor: field },
            '.Tab:hover': { backgroundColor: raised },
            '.Tab--selected': { border: '0', boxShadow: 'none', backgroundColor: raised },
            '.Tab--selected:focus': { border: '0', boxShadow: 'none', backgroundColor: raised },
            '.AccordionItem': { border: '0', boxShadow: 'none', backgroundColor: field },
            '.Block': { border: '0', boxShadow: 'none', backgroundColor: surface },
        },
    };
};

export interface CardForm {
    confirm: () => Promise<string | null>;
    close: () => void;
}

interface CardFormOptions {
    host: HTMLElement;
    publishableKey: string;
    clientSecret: string;
    language: string;
    onReady: () => void;
    onError: () => void;
}

export const openCardForm = async (options: CardFormOptions): Promise<CardForm> => {
    const { host, publishableKey, clientSecret, language, onReady, onError } = options;
    const stripe = (await loadScript())(publishableKey, { locale: stripeLocale(language) });
    const checkout = stripe.initCheckoutElementsSdk({
        clientSecret,
        elementsOptions: { appearance: appearance(host) },
    });
    const element = checkout.createPaymentElement({
        layout: { type: 'tabs' },
        terms: { card: 'never', applePay: 'never', googlePay: 'never' },
        wallets: { link: 'never' },
    });
    element.on('ready', onReady);
    element.on('loaderror', onError);
    element.mount(host);
    const actions = checkout.loadActions();
    actions.then((loaded) => !loaded.actions && onError()).catch(onError);
    return {
        confirm: async () => {
            const loaded = await actions;
            if (!loaded.actions) return loaded.error?.message ?? '';
            const result = await loaded.actions.confirm({ redirect: 'if_required' });
            return result.type === 'error' ? (result.error?.message ?? '') : null;
        },
        close: () => {
            if (element.destroy) element.destroy();
            else element.unmount?.();
        },
    };
};
