import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Copy } from 'lucide-react';
import { useResource, useServices } from '../app/Services';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    Loading,
    Notice,
    Page,
    paper,
    Portrait,
    primary,
    quiet,
    secondary,
    SeatedMimu,
} from '../components/ui/primitives';
import { formRig } from '../../../shared/presentation';

export function FormsPage() {
    const { api } = useServices();
    const forms = useResource((signal) => api.getForms(signal), [api]);
    const [filter, setFilter] = useState('All forms');
    const cards =
        forms.value?.filter(
            (f) =>
                filter === 'All forms' ||
                (filter === 'Rested' && f.code.startsWith('R')) ||
                (filter === 'Sleepy' && f.code.startsWith('S')) ||
                (filter === 'Taking it slow' && f.code.endsWith('D')),
        ) || [];
    return (
        <Page
            heading="Meet the Mimu forms."
            caption="A little sunny, a little sleepy, or a bit of everything. There are 16 forms to meet, and no best Mimu to earn."
        >
            <section
                className="mb-12 mt-6 grid gap-6 md:grid-cols-2"
                aria-label="The Mimu family"
            >
                <div className="self-center">
                    <a href="#all-forms" className={quiet}>
                        Look through the forms <ArrowRight className="size-4" />
                    </a>
                    <p className="mt-5 max-w-sm text-sm leading-relaxed text-[#c4d7c7]">
                        The same blue heart. A different way of being. A form
                        reflects one week, and can change with the next.
                    </p>
                </div>
                <div className="flex h-48 items-end justify-center sm:h-60">
                    {['RPCE', 'RPCD', 'SPCD'].map((code) => {
                        const f = forms.value?.find((f) => f.code === code);
                        return (
                            f && (
                                <Portrait
                                    key={code}
                                    rig={formRig(f)}
                                    className="h-full w-1/3"
                                />
                            )
                        );
                    })}
                </div>
            </section>
            <section id="all-forms" aria-labelledby="gallery-title">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <h2
                        id="gallery-title"
                        className="font-display text-3xl sm:text-4xl"
                    >
                        A familiar <em className="text-mint">feeling.</em>
                    </h2>
                    <p role="status" className="text-xs">
                        {cards.length} forms shown
                    </p>
                </div>
                <div
                    role="group"
                    aria-label="Filter Mimu forms"
                    className="my-6 flex flex-wrap gap-2"
                >
                    {['All forms', 'Rested', 'Sleepy', 'Taking it slow'].map(
                        (label) => (
                            <button
                                key={label}
                                type="button"
                                aria-pressed={filter === label}
                                onClick={() => setFilter(label)}
                                className={
                                    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border px-4 py-2 text-xs font-medium active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream ' +
                                    (label === filter
                                        ? 'border-mint bg-mint text-ink hover:bg-[#dcf0c3]'
                                        : 'border-[#6e8975] bg-forest text-cream hover:border-mint hover:bg-forest-light')
                                }
                            >
                                {label}
                            </button>
                        ),
                    )}
                </div>
                {forms.loading ? (
                    <Loading message="Loading the form guide…" />
                ) : forms.error ? (
                    <Notice error={forms.error} onRetry={forms.reload} />
                ) : (
                    <ul className="grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
                        {cards.map((f) => (
                            <li key={f.code}>
                                <Link
                                    to={`/mimu-forms/${f.code.toLowerCase()}`}
                                    aria-label={`View ${f.name}`}
                                    className={
                                        paper +
                                        ' group flex h-full flex-col p-4 sm:p-5'
                                    }
                                >
                                    <span className="text-xs font-semibold">
                                        {f.code}
                                    </span>
                                    <Portrait
                                        rig={formRig(f)}
                                        className="my-2 h-44 w-full transition-transform group-hover:-translate-y-1 motion-reduce:transform-none"
                                    />
                                    <h3 className="font-display text-2xl">
                                        {f.name}
                                    </h3>
                                    <p className="mb-5 mt-3 text-sm leading-relaxed">
                                        {f.description}
                                    </p>
                                    <span className="mt-auto inline-flex min-h-11 items-center gap-2 text-xs font-semibold underline-offset-4 group-hover:underline">
                                        View form{' '}
                                        <ArrowRight className="size-4" />
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <section className="my-16 grid gap-6 md:grid-cols-2">
                <h2 className="font-display text-3xl leading-tight">
                    The same blue heart.
                    <br />
                    <em className="text-mint">A different way of being.</em>
                </h2>
                <div className="grid gap-4 text-sm leading-relaxed">
                    <p>
                        The four letters describe Rest, Feelings, Pressure and
                        Energy, in that order. Open or sleepy eyes, a smile or
                        soft frown, relaxed or raised shoulders, and a different
                        pace.
                    </p>
                    <p>
                        Each of the 16 forms has slender, medium and fuller
                        artwork. This guide shows medium builds. Your optional
                        measurement profile selects the build separately.
                    </p>
                    <Link
                        to="/checkin"
                        className={primary + ' justify-self-start'}
                    >
                        Start my check-in
                    </Link>
                </div>
            </section>
        </Page>
    );
}
export function FormDetailPage() {
    const { api } = useServices();
    const { code = '' } = useParams();
    const form = useResource(
        (signal) => api.getForm(code.toUpperCase(), signal),
        [api, code],
    );
    const [copied, setCopied] = useState(false),
        [copyError, setCopyError] = useState(false);
    return (
        <Page heading={form.value?.name || 'Mimu form'}>
            <Link to="/mimu-forms" className={quiet + ' mt-5'}>
                <ArrowLeft className="size-4" />
                Back to all forms
            </Link>
            {form.loading ? (
                <Loading />
            ) : form.error ? (
                <Notice error={form.error} onRetry={form.reload} />
            ) : (
                form.value && (
                    <div className="mt-6 grid items-center gap-8 md:grid-cols-2">
                        <div className="relative">
                            <span
                                aria-hidden="true"
                                className="absolute inset-x-[12%] bottom-[4%] h-10 rounded-[50%] bg-[#173e3b]"
                            />
                            <Portrait
                                rig={formRig(form.value)}
                                animated
                                className="relative mx-auto h-[min(56dvh,500px)] w-full max-w-sm"
                            />
                        </div>
                        <section className={paper}>
                            <p className="text-xs font-semibold">
                                {form.value.code} | Medium build shown
                            </p>
                            <h2 className="mt-3 font-display text-3xl">
                                {form.value.name}
                            </h2>
                            <p className="mt-4 text-sm leading-relaxed">
                                {form.value.description}
                            </p>
                            <dl className="mt-6 grid grid-cols-2 gap-4">
                                {form.value.traits.map((t, index) => (
                                    <div
                                        key={t.label}
                                        className="border-t border-[#b6c59b] pt-3 text-sm"
                                    >
                                        <dt className="mb-2 flex items-center gap-2 text-xs">
                                            <CategoryIcon
                                                id={
                                                    [
                                                        'rest',
                                                        'feelings',
                                                        'pressure',
                                                        'energy',
                                                    ][index]
                                                }
                                                className="size-4"
                                            />
                                            {t.label}
                                        </dt>
                                        <dd className="font-medium">
                                            {t.value}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                            <div className="mt-6 flex flex-wrap gap-3">
                                <Link className={primary} to="/checkin">
                                    Take my weekly check-in
                                </Link>
                                <button
                                    className={quiet}
                                    onClick={async () => {
                                        try {
                                            await navigator.clipboard.writeText(
                                                form.value!.code,
                                            );
                                            setCopied(true);
                                            setCopyError(false);
                                        } catch {
                                            setCopyError(true);
                                        }
                                    }}
                                >
                                    <Copy className="size-4" />
                                    {copied ? 'Code copied' : 'Copy form code'}
                                </button>
                            </div>
                            {copyError && (
                                <Notice>
                                    Select and copy the form code above.
                                </Notice>
                            )}
                        </section>
                    </div>
                )
            )}
        </Page>
    );
}
export function NotFoundPage() {
    return (
        <Page heading="This path is a little overgrown.">
            <div className="mt-7 flex flex-wrap items-center gap-8">
                <SeatedMimu className="h-64 w-48" />
                <div>
                    <p className="max-w-md text-sm leading-relaxed">
                        We could not find this page. Take a familiar path back.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <Link className={primary} to="/dashboard">
                            Back to my clearing
                        </Link>
                        <Link className={secondary} to="/">
                            Homepage
                        </Link>
                    </div>
                </div>
            </div>
        </Page>
    );
}
export function InformationPage({
    kind,
}: {
    kind: 'about' | 'privacy' | 'contact';
}) {
    const { isDemo } = useServices();
    const content = isDemo
        ? {
              about: {
                  title: 'A little space for your week.',
                  text: 'Miru is a weekly reflection demo. Questions cover your week. Your answers choose a Mimu form. Results are reflections, not diagnoses or health advice.',
              },
              privacy: {
                  title: 'About your demo data.',
                  text: 'This local demo stores profiles, preferences, drafts and saved reflections on its demo server. Signed-in demo sessions can request AI wellbeing suggestions; only your form, context letters and coarse category bands are sent, never your name, birth date or measurements, and nothing is stored. Date of birth stays in your profile and is excluded from results and exports. Use Account settings to clear your data.',
              },
              contact: {
                  title: 'About this preview.',
                  text: 'This is a local development demo. A contact service has not been connected. You can return to the app to try the questionnaire and review the form guide.',
              },
          }[kind]
        : {
              about: {
                  title: 'A little space for your week.',
                  text: 'Miru is a weekly reflection space with Mimu. Questions cover your week, and your answers choose a Mimu form. Results are reflections, not diagnoses or health advice.',
              },
              privacy: {
                  title: 'About your data.',
                  text: 'Miru stores your profile, preferences, check-in drafts, and saved reflections in your Supabase-backed account with Google sign-in. Signed-in users can request AI wellbeing suggestions; only your form, context letters, and coarse category bands are sent, never your name, birth date, or measurements, and AI chats are not stored. Date of birth stays in your profile and is excluded from results and exports. Use Account settings to clear your data at any time.',
              },
              contact: {
                  title: 'About Miru.',
                  text: 'A direct contact form is not connected yet. You can return to the app to take a weekly check-in or explore the Mimu form guide.',
              },
          }[kind];
    return (
        <Page heading={content.title}>
            <section className={paper + ' mt-8 max-w-2xl'}>
                <p className="text-sm leading-relaxed">{content.text}</p>
                <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <Link className={quiet} to="/">
                        Back to Miru
                    </Link>
                    {kind === 'privacy' && (
                        <Link className={quiet} to="/account-settings">
                            Account settings
                        </Link>
                    )}
                </div>
            </section>
        </Page>
    );
}
