import { z } from 'zod';

import { tooClose } from '../ring/schedule';
import { conditionIds } from './health-terms';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM');
const shortText = z.string().trim().min(1).max(80);

export const medicineSchema = z.object({
  name: shortText,
  dose: z.string().trim().max(60).optional(), // as the family writes it, read back verbatim
  times: z.array(time).max(6).default([]),
  forCondition: z.enum(conditionIds).optional(),
});

// International format with the country code, so the parent's phone in India can
// reach a son in London: "+447700900123", "+919812345678".
const phone = z.string().trim().regex(/^\+[1-9]\d{7,14}$/, 'Use the international format, e.g. +919812345678');

export const personSchema = z.object({
  name: shortText,
  relation: z.string().trim().max(40), // "beta", "padosi", "purani saheli"
  // "अपने लोग" on the parent's phone: the photo's path in the private "photos" bucket, one line about them, a number to call.
  photoUri: z.string().max(120).optional(),
  about: z.string().trim().max(100).optional(), // "लंदन में रहता है, हर रविवार फ़ोन करता है"
  phone: phone.optional(),
});

export const contactSchema = z.object({
  name: shortText,
  relation: z.string().trim().max(40), // "beta", "padosi"
  phone,
  email: z.email().max(120).optional(),
});

// Something the parent asks again and again, and the family's answer, given the same calm way every time.
export const answerSchema = z.object({
  asks: z.string().trim().min(3).max(100), // "Rahul kab aayega?"
  say: z.string().trim().min(2).max(160), // "Rahul Holi par aayega, 14 March ko"
});

export const routineSchema = z.object({
  label: shortText, // "shaam ki walk", "mandir jaana"
  when: z.enum(['morning', 'afternoon', 'evening', 'any']).default('any'),
});

/**
 * Everything the family tells Saathi about their parent. Every section is
 * optional: with nothing filled in, Saathi is a companion only and asks no
 * health questions at all.
 */
export const careProfileSchema = z.object({
  elder: z.object({
    name: shortText,
    addressAs: shortText, // "Amma", "Papa ji", "Dadi"
    language: z.enum(['hi', 'hinglish', 'en']).default('hinglish'),
    gender: z.enum(['female', 'male', 'unspecified']).default('unspecified'),
    hearing: z.enum(['normal', 'reduced', 'low']).default('normal'),
  }),
  callTimes: z
    .array(time)
    .min(1)
    .max(3)
    .refine((t) => !tooClose(t), 'Keep the calls at least an hour apart')
    .default(['10:30']),
  callMinutes: z.number().int().min(3).max(15).default(5),
  conditions: z.array(z.enum(conditionIds)).default([]),
  medicines: z.array(medicineSchema).max(15).default([]),
  doctorAdvice: z.array(z.string().trim().max(120)).max(5).default([]), // e.g. "walk 30 minutes daily"
  routines: z.array(routineSchema).max(8).default([]),
  interests: z.array(z.string().trim().max(60)).max(10).default([]),
  hometown: z.string().trim().max(60).optional(),
  people: z.array(personSchema).max(15).default([]),
  answers: z.array(answerSchema).max(10).default([]),
  // Who the Help button reaches, in order: the first one is called straight away.
  emergencyContacts: z.array(contactSchema).max(5).default([]),
  // The gentle three-word recall game in each call (src/call/plan.ts).
  memoryGame: z.boolean().default(true),
  // "Where am I?": how the family describes home. The precise pin is saved from the parent's phone.
  home: z
    .object({
      landmark: z.string().trim().max(80).optional(), // finishes "आपका घर …": "हनुमान मंदिर के पास"
      address: z.string().trim().max(160).optional(),
    })
    .optional(),
});

export type CareProfile = z.infer<typeof careProfileSchema>;
export type CareProfileInput = z.input<typeof careProfileSchema>;
export type EmergencyContact = z.infer<typeof contactSchema>;
