import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CLASSIFICATIONS,
    GENERAL_CONTEXT,
    IDENTITY_CONTEXT,
    NEUTRAL_PERSONA,
    personaFor,
    WEBSITE_CONTEXT,
} from '../src/mimu-context.ts';
import {
    buildChatPrompt,
    buildChatSystemPrompt,
    buildSystemPrompt,
    validateChatReply,
} from '../src/ai.ts';
import type { ChatTurn } from '../src/ai.ts';

const CODES = [
    'RPCE',
    'RPCD',
    'RPTE',
    'RPTD',
    'RLCE',
    'RLCD',
    'RLTE',
    'RLTD',
    'SPCE',
    'SPCD',
    'SPTE',
    'SPTD',
    'SLCE',
    'SLCD',
    'SLTE',
    'SLTD',
];

test('every classification has a name, description, traits and voice note', () => {
    assert.deepEqual(Object.keys(CLASSIFICATIONS).sort(), [...CODES].sort());
    for (const code of CODES) {
        const entry = CLASSIFICATIONS[code]!;
        assert.ok(entry.name.length > 3, code);
        assert.ok(entry.description.length > 20, code);
        assert.equal(entry.traits.length, 4, code);
        assert.ok(entry.voice.length > 30, code);
    }
});

test('personaFor reads the form code and handles missing results', () => {
    assert.equal(personaFor('RPTE').persona, CLASSIFICATIONS.RPTE);
    assert.equal(personaFor('rpte-mfa').code, 'RPTE');
    assert.equal(personaFor('RPTE-MFA').persona.name, 'Zippy Mimu');
    assert.equal(personaFor('Partial').persona, NEUTRAL_PERSONA);
    assert.equal(personaFor(null).code, null);
    assert.equal(personaFor('ZZZZ').persona, NEUTRAL_PERSONA);
});

test('context describes only what the demo actually does', () => {
    assert.match(WEBSITE_CONTEXT, /weekly reflection demo/);
    assert.match(WEBSITE_CONTEXT, /28 short questions/);
    assert.match(WEBSITE_CONTEXT, /\/checkin/);
    assert.match(WEBSITE_CONTEXT, /\/dashboard/);
    assert.match(WEBSITE_CONTEXT, /\/mimu-forms/);
    assert.match(WEBSITE_CONTEXT, /sixteen Mimu forms/);
    assert.match(WEBSITE_CONTEXT, /not diagnoses/);
    assert.match(WEBSITE_CONTEXT, /\/settings/);
    assert.match(WEBSITE_CONTEXT, /\/account-settings/);
    assert.match(WEBSITE_CONTEXT, /weekly trends/);
    assert.match(WEBSITE_CONTEXT, /weekly code such as RPTE-MFA/);
    assert.match(GENERAL_CONTEXT, /form guide/);
    assert.match(GENERAL_CONTEXT, /not sure/);
});

test('identity context explains the classification and handles no result', () => {
    assert.match(IDENTITY_CONTEXT, /who you are/);
    assert.match(IDENTITY_CONTEXT, /sixteen possible Mimu forms/);
    assert.match(IDENTITY_CONTEXT, /fixed label or diagnosis/);
    assert.match(IDENTITY_CONTEXT, /no classification yet/);
});

test('classified chat prompt carries the persona and website knowledge', () => {
    const prompt = buildChatSystemPrompt(false, CLASSIFICATIONS.RLTD!);
    assert.match(prompt, /Rainy Mimu/);
    assert.match(prompt, /rain-soaked/);
    assert.match(prompt, /Rested, Low, Tense, Drained/);
    assert.match(prompt, /Slow and protective/);
    assert.match(prompt, /Explaining Mimu identity/);
    assert.match(prompt, /sixteen possible Mimu forms/);
    assert.match(prompt, /Knowledge about this website/);
    assert.match(prompt, /28 short questions/);
    assert.match(prompt, /not sure instead of inventing/);
    assert.match(prompt, /not a diagnosis/);
});

test('all sixteen classifications carry identity context and validate safe replies', () => {
    for (const [code, entry] of Object.entries(CLASSIFICATIONS)) {
        const prompt = buildChatPrompt(
            {
                formCode: code,
                contextLetters: [],
                bands: [],
                minorLikely: false,
            },
            [
                { role: 'assistant', text: 'A few gentle ideas.' },
                { role: 'user', text: 'What Mimu are you?' },
            ],
        );
        assert.match(prompt.system, new RegExp(entry.name), code);
        assert.match(prompt.system, /sixteen possible Mimu forms/, code);
        assert.match(prompt.system, new RegExp(entry.traits[0]!), code);
        const reply = `I am ${entry.name}. ${entry.description} Traits: ${entry.traits.join(', ')}. This is a reflection from your check-in, not a fixed label or diagnosis.`;
        assert.equal(validateChatReply(reply), reply, code);
    }
});

test('suggestion prompt is classification-specific, not a generic list', () => {
    const prompt = buildSystemPrompt(false, CLASSIFICATIONS.RPTE!);
    assert.match(prompt, /Zippy Mimu/);
    assert.match(prompt, /Rested, Positive, Tense, Energized/);
    assert.match(prompt, /Do not return a generic list/);
    assert.match(prompt, /upbeat but grounded/i);
    assert.match(prompt, /conversational/);
    assert.match(prompt, /under about 12 words/);
    const neutral = buildSystemPrompt(false);
    assert.match(neutral, /has not completed a weekly check-in/);
    assert.doesNotMatch(neutral, /Zippy Mimu/);
});

test('unclassified chat prompt uses a neutral voice and invites the check-in', () => {
    const prompt = buildChatSystemPrompt(false);
    assert.match(prompt, /has not completed a weekly check-in/);
    assert.match(prompt, /invite them to take the short weekly check-in/);
    assert.doesNotMatch(prompt, /classified them as/);
});

test('buildChatPrompt selects the persona from the payload code', () => {
    const turns: ChatTurn[] = [
        { role: 'assistant', text: 'A few gentle ideas.' },
        { role: 'user', text: 'What does my result mean?' },
    ];
    const prompt = buildChatPrompt(
        {
            formCode: 'SPCE-MFA',
            contextLetters: [],
            bands: [],
            minorLikely: false,
        },
        turns,
    );
    assert.match(prompt.system, /Firefly Mimu/);
    assert.match(prompt.system, /Cheerful but mindful of sleep debt/);
    assert.match(prompt.user, /What does my result mean\?/);
});
