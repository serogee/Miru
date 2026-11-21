import { vi } from 'vitest';

export type QueryResult = {
    data?: unknown;
    error?: { message: string } | null;
};

export type SupabaseMock = {
    getSession: ReturnType<typeof vi.fn>;
    onAuthStateChange: ReturnType<typeof vi.fn>;
    signInWithOAuth: ReturnType<typeof vi.fn>;
    signOut: ReturnType<typeof vi.fn>;
    from: ReturnType<typeof vi.fn>;
    select: ReturnType<typeof vi.fn>;
    eq: ReturnType<typeof vi.fn>;
    lt: ReturnType<typeof vi.fn>;
    order: ReturnType<typeof vi.fn>;
    limit: ReturnType<typeof vi.fn>;
    maybeSingle: ReturnType<typeof vi.fn>;
    single: ReturnType<typeof vi.fn>;
    upsert: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    results: Map<string, QueryResult>;
    calls: Array<{
        table: string;
        method: string;
        filters: Array<[string, unknown]>;
    }>;
};

export function createSupabaseMock(): SupabaseMock {
    const results = new Map<string, QueryResult>();
    const calls: SupabaseMock['calls'] = [];
    let currentTable = '';
    let currentMethod = '';
    let currentFilters: Array<[string, unknown]> = [];

    const record = () => {
        calls.push({
            table: currentTable,
            method: currentMethod,
            filters: [...currentFilters],
        });
    };
    const resetChain = () => {
        currentFilters = [];
    };
    const resultFor = (method: string): QueryResult =>
        results.get(`${currentTable}:${method}`) || { data: null, error: null };

    const chain: Record<string, ReturnType<typeof vi.fn>> = {
        select: vi.fn((...args: unknown[]) => {
            currentMethod = 'select';
            if (args.length) {
                /* selected columns captured implicitly */
            }
            return chain;
        }),
        eq: vi.fn((column: string, value: unknown) => {
            currentFilters.push([column, value]);
            return chain;
        }),
        lt: vi.fn((column: string, value: unknown) => {
            currentFilters.push([`${column} <`, value]);
            return chain;
        }),
        order: vi.fn(() => chain),
        limit: vi.fn(() => chain),
        maybeSingle: vi.fn(async () => {
            record();
            const r = resultFor('maybeSingle');
            resetChain();
            return r;
        }),
        single: vi.fn(async () => {
            record();
            const r = resultFor('single');
            resetChain();
            return r;
        }),
        upsert: vi.fn(async (payload: unknown) => {
            currentMethod = 'upsert';
            record();
            const r = resultFor('upsert');
            resetChain();
            return { ...r, data: payload };
        }),
        delete: vi.fn(() => {
            currentMethod = 'delete';
            resetChain();
            return chain;
        }),
        insert: vi.fn(async (payload: unknown) => {
            currentMethod = 'insert';
            record();
            const r = resultFor('insert');
            resetChain();
            return { ...r, data: payload };
        }),
    };

    const from = vi.fn((table: string) => {
        currentTable = table;
        resetChain();
        return chain;
    });

    const getSession = vi.fn(async () => ({ data: { session: null } }));
    const onAuthStateChange = vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
    }));
    const signInWithOAuth = vi.fn(async () => ({ error: null }));
    const signOut = vi.fn(async () => ({ error: null }));

    return {
        getSession,
        onAuthStateChange,
        signInWithOAuth,
        signOut,
        from,
        ...chain,
        results,
        calls,
    } as unknown as SupabaseMock;
}

/** Install a runtime mock for '@supabase/supabase-js' using the given mock. */
export function mockSupabase(mock: SupabaseMock) {
    vi.doMock('@supabase/supabase-js', () => ({
        createClient: vi.fn(() => ({
            auth: {
                getSession: mock.getSession,
                onAuthStateChange: mock.onAuthStateChange,
                signInWithOAuth: mock.signInWithOAuth,
                signOut: mock.signOut,
            },
            from: mock.from,
        })),
    }));
}
