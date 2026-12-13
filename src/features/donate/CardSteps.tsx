import { TextLink } from '@/ui';
import styles from './Card.module.css';

function Shot({ src, alt }: { src: string; alt: string }) {
    return <img className={styles.shot} src={src} alt={alt} loading="lazy" decoding="async" />;
}

export function RazerSteps() {
    return (
        <ol className={styles.guide}>
            <li>
                Open{' '}
                <TextLink href="https://www.razer.com/gift-cards" external>
                    razer.com/gift-cards
                </TextLink>
                , find <strong>Razer Gift Card (eGift)</strong>, pick an amount and click <strong>Add to cart</strong>.
                Cards come in $10, $20, $50, $100, $200 and $500; combine smaller ones for other amounts.
                <Shot
                    src="/images/donate/razer-1.webp"
                    alt="Razer Gift Card (eGift) section with amount picker and Add to cart button"
                />
            </li>
            <li>
                Click <strong>Checkout</strong> and pay with your card.
                <Shot src="/images/donate/razer-2.webp" alt="Razer cart with Checkout button highlighted" />
            </li>
            <li>Send us the code(s) below.</li>
        </ol>
    );
}

export function AppleSteps() {
    return (
        <ol className={styles.guide}>
            <li>
                Open the{' '}
                <TextLink href="https://www.amazon.com/Apple-Gift-Card-accessories-Delivery/dp/B08F3C99KN/" external>
                    Apple Gift Card on Amazon
                </TextLink>{' '}
                and pick an amount.
            </li>
            <li>
                Under <strong>Delivery</strong>, choose <strong>Shareable link</strong>. Leave the gift message empty
                and use any name; we won&apos;t read either.
                <Shot src="/images/donate/apple-1.webp" alt="Amazon delivery options with Shareable link selected" />
            </li>
            <li>Check out. The link shows up in your Amazon order details within a few minutes.</li>
            <li>Send us the link below.</li>
        </ol>
    );
}
