import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useResource, useServices } from '../app/Services';
import {
    inputStyle,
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

export function FormsPage() {
    const { api } = useServices();
    const forms = useResource((signal) => api.getForms(signal), [api]);
    const [filter, setFilter] = useState('all');
    return (
        <Page
            heading="The many forms of Mimu."
            caption="Sixteen ways a week can feel. A form reflects your answers for one week, and can change with the next."
        >
            <div className="mt-8 grid items-start gap-8 md:grid-cols-[200px_1fr]">
                <aside>
                    <label className="grid gap-2 text-sm">
                        Find a form
                        <select
                            className={inputStyle}
                            value={filter}
                            onChange={(event) => setFilter(event.target.value)}
                        >
                            <option value="all">All forms</option>
                            <option value="R">More rested</option>
                            <option value="S">Less rested</option>
                            <option value="E">More energy</option>
                            <option value="D">Less energy</option>
                        </select>
                    </label>
                    <p className="mt-5 text-xs leading-relaxed text-[#c4d7c7]">
                        Rest, Feelings, Pressure and Energy determine the
                        four-letter code. The other categories provide context.
                    </p>
                    <p className="mt-4 text-xs leading-relaxed text-[#c4d7c7]">
                        Each form has slender, medium and fuller artwork. The
                        guide shows medium builds. Build is selected separately
                        from your optional measurement profile.
                    </p>
                    <Link className={quiet + ' mt-5'} to="/dashboard">
                        Back to my clearing
                    </Link>
                </aside>
                <div>
                    {forms.loading ? (
                        <Loading message="Loading the form guide…" />
                    ) : forms.error ? (
                        <Notice error={forms.error} onRetry={forms.reload} />
                    ) : (
                        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                            {forms.value
                                ?.filter(
                                    (form) =>
                                        filter === 'all' ||
                                        (filter === 'R' || filter === 'S'
                                            ? form.code.startsWith(filter)
                                            : form.code.endsWith(filter)),
                                )
                                .map((form) => (
                                    <li key={form.code}>
                                        <Link
                                            to={`/mimu-forms/${form.code.toLowerCase()}`}
                                            className="group block h-full rounded-[5px] border border-[#718b73] bg-[#103a3b] px-3 pb-5 pt-2 hover:border-mint hover:bg-[#234c47]"
                                        >
                                            <Portrait
                                                artwork={form.artwork}
                                                className="h-44 w-full transition-transform group-hover:-translate-y-1 motion-reduce:transform-none"
                                            />
                                            <h2 className="mt-2 font-display text-xl">
                                                {form.name}
                                            </h2>
                                            <p className="mt-1 text-xs text-[#c4d7c7]">
                                                {form.code}
                                            </p>
                                        </Link>
                                    </li>
                                ))}
                        </ul>
                    )}
                </div>
            </div>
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
    return (
        <Page heading={form.value?.name || 'Mimu form'}>
            <Link className={quiet + ' mt-5'} to="/mimu-forms">
                Back to all forms
            </Link>
            {form.loading ? (
                <Loading />
            ) : form.error ? (
                <Notice error={form.error} onRetry={form.reload} />
            ) : (
                form.value && (
                    <div className="mt-6 grid items-center gap-8 md:grid-cols-2">
                        <Portrait
                            artwork={form.value.artwork}
                            priority
                            className="mx-auto h-[min(56dvh,500px)] w-full max-w-sm"
                        />
                        <section className={paper}>
                            <p className="text-xs font-semibold">
                                {form.value.code} · Medium build shown
                            </p>
                            <h2 className="mt-3 font-display text-3xl">
                                {form.value.name}
                            </h2>
                            <p className="mt-4 text-sm leading-relaxed">
                                {form.value.description}
                            </p>
                            <dl className="mt-6 grid gap-4">
                                {form.value.traits.map((trait) => (
                                    <div
                                        key={trait.label}
                                        className="flex justify-between gap-5 border-t border-[#b6c59b] pt-3 text-sm"
                                    >
                                        <dt>{trait.label}</dt>
                                        <dd>{trait.value}</dd>
                                    </div>
                                ))}
                            </dl>
                            <Link className={primary + ' mt-7'} to="/checkin">
                                Take my weekly check-in
                            </Link>
                        </section>
                    </div>
                )
            )}
        </Page>
    );
}
export function NotFoundPage() {
    return (
        <Page heading="A little off the path.">
            <div className="mt-7 flex flex-wrap items-center gap-8">
                <SeatedMimu className="h-64 w-48" />
                <div>
                    <p className="max-w-md text-sm leading-relaxed">
                        This page could not be found. Your clearing is still
                        here.
                    </p>
                    <Link className={primary + ' mt-6'} to="/dashboard">
                        Back to my clearing
                    </Link>
                    <Link className={secondary + ' ml-3 mt-6'} to="/">
                        Homepage
                    </Link>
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
    const content = {
        about: {
            title: 'A little space for your week.',
            text: 'Miru is a weekly reflection demo. Questions cover your week. Your answers choose a Mimu form. Results are reflections, not diagnoses or health advice.',
        },
        privacy: {
            title: 'About your demo data.',
            text: 'This local demo stores profiles, drafts and saved reflections on its demo server. It uses a session cookie to connect this browser to that data. Google sign-in and AI services are not connected. Date of birth stays in the profile and is excluded from results and exports. Use Account settings to clear your demo data. This demo does not provide production account security or a published privacy policy.',
        },
        contact: {
            title: 'About this preview.',
            text: 'This is a local development demo. A contact service has not been connected. You can return to the app to try the questionnaire and review the form guide.',
        },
    }[kind];
    return (
        <Page heading={content.title}>
            <section className={paper + ' mt-8 max-w-2xl'}>
                <p className="text-sm leading-relaxed">{content.text}</p>
                <Link className={quiet + ' mt-5'} to="/">
                    Back to Miru
                </Link>
                {kind === 'privacy' && (
                    <Link
                        className={quiet + ' ml-4 mt-5'}
                        to="/account-settings"
                    >
                        Account settings
                    </Link>
                )}
            </section>
        </Page>
    );
}
