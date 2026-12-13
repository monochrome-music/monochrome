import { beforeEach, describe, expect, it } from 'vitest';
import { addToSearchHistory, clearSearchHistory, getSearchHistory, removeFromSearchHistory } from './search-history';

describe('search history', () => {
    beforeEach(clearSearchHistory);

    it('keeps the newest ten unique queries first', () => {
        for (let i = 0; i < 12; i++) addToSearchHistory(`q${i}`);
        addToSearchHistory(' q5 ');
        expect(getSearchHistory()).toEqual(['q5', 'q11', 'q10', 'q9', 'q8', 'q7', 'q6', 'q4', 'q3', 'q2']);
        expect(JSON.parse(localStorage.getItem('search-history') ?? '[]')).toEqual(getSearchHistory());
    });

    it('removes single entries and clears', () => {
        addToSearchHistory('a');
        addToSearchHistory('b');
        removeFromSearchHistory('a');
        expect(getSearchHistory()).toEqual(['b']);
        clearSearchHistory();
        expect(getSearchHistory()).toEqual([]);
    });
});
