import type { MessageKey } from '@/i18n/keys';

interface HowTo {
    title: MessageKey;
    steps: MessageKey[];
    tips: MessageKey[];
}

type HowToMode = 'legacy' | 'autoeq' | 'parametric' | 'speaker';

const EQ_HOWTO: Record<HowToMode, HowTo> = {
    legacy: {
        title: 'settings.eq.howTo.legacy.title',
        steps: [
            'settings.eq.howTo.legacy.step1',
            'settings.eq.howTo.legacy.step2',
            'settings.eq.howTo.legacy.step3',
            'settings.eq.howTo.legacy.step4',
            'settings.eq.howTo.legacy.step5',
            'settings.eq.howTo.legacy.step6',
            'settings.eq.howTo.legacy.step7',
            'settings.eq.howTo.legacy.step8',
        ],
        tips: ['settings.eq.howTo.legacy.tip1'],
    },
    autoeq: {
        title: 'settings.eq.howTo.autoeq.title',
        steps: [
            'settings.eq.howTo.autoeq.step1',
            'settings.eq.howTo.autoeq.step2',
            'settings.eq.howTo.autoeq.step3',
            'settings.eq.howTo.autoeq.step4',
            'settings.eq.howTo.autoeq.step5',
            'settings.eq.howTo.autoeq.step6',
        ],
        tips: ['settings.eq.howTo.autoeq.tip1'],
    },
    parametric: {
        title: 'settings.eq.howTo.parametric.title',
        steps: [
            'settings.eq.howTo.parametric.step1',
            'settings.eq.howTo.parametric.step2',
            'settings.eq.howTo.parametric.step3',
            'settings.eq.howTo.parametric.step4',
        ],
        tips: ['settings.eq.howTo.parametric.tip1', 'settings.eq.howTo.parametric.tip2'],
    },
    speaker: {
        title: 'settings.eq.howTo.speaker.title',
        steps: [
            'settings.eq.howTo.speaker.step1',
            'settings.eq.howTo.speaker.step2',
            'settings.eq.howTo.speaker.step3',
            'settings.eq.howTo.speaker.step4',
            'settings.eq.howTo.speaker.step5',
            'settings.eq.howTo.speaker.step6',
            'settings.eq.howTo.speaker.step7',
            'settings.eq.howTo.speaker.step8',
        ],
        tips: ['settings.eq.howTo.speaker.tip1'],
    },
};

export const howToFor = (mode: string): HowTo | null => (mode in EQ_HOWTO ? EQ_HOWTO[mode as HowToMode] : null);
