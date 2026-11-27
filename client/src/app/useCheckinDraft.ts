import { useEffect, useRef, useState } from 'react';
import type { Answer, CheckinSession } from '../../../shared/contracts';
import { asError } from './Services';
import type { ApplicationServices } from '../integrations/contracts';

export type PendingAdvance = {
    questionId: string;
    choiceId: string;
    token: number;
};

export function useCheckinDraft(api: ApplicationServices, ownerKey: string) {
    const [session, setSession] = useState<CheckinSession | null>(null);
    const [answers, updateAnswers] = useState<Answer[]>([]);
    const [note, updateNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const [pendingAdvance, setPendingAdvance] = useState<PendingAdvance | null>(
        null,
    );
    const current = useRef<CheckinSession | null>(null);
    const values = useRef({ answers, note });
    const generation = useRef(0);
    const intent = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const queue = useRef<Promise<unknown>>(Promise.resolve());
    const pending = useRef(0);
    function cancelNavigation(clearTimer = false) {
        intent.current++;
        setPendingAdvance(null);
        if (clearTimer && timer.current) {
            clearTimeout(timer.current);
            timer.current = null;
        }
    }
    useEffect(
        () => () => {
            generation.current++;
            cancelNavigation(true);
            current.current = null;
        },
        [ownerKey],
    );
    function load(value: CheckinSession | null) {
        generation.current++;
        cancelNavigation(true);
        current.current = value;
        setSession(value);
        if (value) {
            setAnswers(value.answers);
            setNote(value.note);
        }
    }
    function setAnswers(value: Answer[]) {
        values.current.answers = value;
        updateAnswers(value);
    }
    function setNote(value: string) {
        values.current.note = value;
        updateNote(value);
    }
    function persist(
        nextAnswers = values.current.answers,
        nextNote = values.current.note,
    ) {
        const epoch = generation.current;
        pending.current++;
        setBusy(true);
        const work = queue.current
            .catch(() => {})
            .then(async () => {
                if (epoch !== generation.current || !current.current) return;
                const next = await api.saveDraft(current.current.id, {
                    answers: nextAnswers,
                    note: nextNote,
                    expectedRevision: current.current.revision,
                });
                if (epoch !== generation.current) return;
                current.current = next;
                setSession(next);
                return next;
            });
        queue.current = work;
        void work
            .finally(() => {
                pending.current--;
                if (!pending.current) setBusy(false);
            })
            .catch(() => {});
        return work;
    }
    function choose(
        questionId: string,
        choiceId: string,
        advance: () => void,
        auto: () => boolean,
    ) {
        if (pending.current) return;
        cancelNavigation(true);
        setError(null);
        setAnswers([
            ...values.current.answers.filter(
                (answer) => answer.questionId !== questionId,
            ),
            { questionId, choiceId },
        ]);
        const token = intent.current;
        const epoch = generation.current;
        if (auto()) setPendingAdvance({ questionId, choiceId, token });
        timer.current = setTimeout(() => {
            timer.current = null;
            setPendingAdvance((currentPending) =>
                currentPending?.token === token ? null : currentPending,
            );
            void persist()
                .then((saved) => {
                    if (
                        saved &&
                        epoch === generation.current &&
                        token === intent.current &&
                        auto()
                    )
                        advance();
                })
                .catch((reason) => {
                    if (epoch === generation.current) setError(asError(reason));
                });
        }, 400);
    }
    return {
        session,
        answers,
        note,
        busy,
        error,
        pendingAdvance,
        setError,
        setAnswers,
        setNote,
        load,
        persist,
        choose,
        cancelNavigation,
        current,
        generation,
        pending,
    };
}
