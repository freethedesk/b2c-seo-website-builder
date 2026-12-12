/**
 * Turning a failed submit into the lines `FormErrorSummary` lists, each linking to its field. Plain functions, so the
 * page's own check and the worker's answer give the same list.
 */
import { fieldProblem } from '@/lib/forms';
import type { EnquiryField } from '@/lib/business';

/** Each field's problem, by input name. */
export type FieldErrors = Record<string, string>;

/** One line of the summary; `target` is the id of the control its link moves to. */
export interface SummaryItem {
  message: string;
  target?: string;
}

/** Every field's problem, from what the form holds: a file input's empty pick is no file. */
export function formProblems(fields: EnquiryField[], data: FormData): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of fields) {
    const values = data.getAll(field.name);
    const strings = values.filter((value): value is string => typeof value === 'string');
    const files = values.filter((value): value is File => typeof value !== 'string' && value.size > 0);
    const problem = fieldProblem(field, strings, files);
    if (problem) errors[field.name] = problem.message;
  }
  return errors;
}

/** The lines in the order the form asks, so the list reads down the form. */
export function summaryItems(errors: FieldErrors, order: { name: string; target: string }[]): SummaryItem[] {
  return order.filter(({ name }) => errors[name]).map(({ name, target }) => ({ message: errors[name], target }));
}

/**
 * The worker's refusal (`{ ok: false, message, field? }`): pinned to its field where it names one the form has, else a
 * line for the whole form.
 */
export function answerProblems(answer: { message?: string; field?: string }, names: string[], fallback: string): { fields: FieldErrors; form?: string } {
  const message = answer.message || fallback;
  return answer.field && names.includes(answer.field) ? { fields: { [answer.field]: message } } : { fields: {}, form: message };
}
