/**
 * Starting points for a new request form. HR can change everything after picking one (the attendance
 * correction keeps its day / check-in / check-out fields, which approving uses to fix the attendance).
 * Texts follow the app's language at the moment the form is made; after that they are the company's own.
 */
import type { FormField, FormKind } from '@/features/requests/api/forms';

export type FormTemplate = {
  key: string;
  kind: FormKind;
  icon: string;
  color: string;
  name: string;
  description: string;
  fields: FormField[];
};

const f = (
  key: string,
  label: string,
  type: FormField['type'],
  required = false,
  extra: Partial<FormField> = {}
): FormField => ({ key, label, type, required, ...extra });

export function formTemplates(t: (k: string) => string): FormTemplate[] {
  const tt = (k: string) => t(`forms.tpl.${k}`);
  return [
    {
      key: 'correction',
      kind: 'ATTENDANCE_CORRECTION',
      icon: 'clock',
      color: '#0891B2',
      name: tt('correction'),
      description: tt('correctionDesc'),
      fields: [
        f('date', tt('day'), 'DATE', true, { fixed: true }),
        f('checkIn', tt('checkIn'), 'TIME', false, { fixed: true }),
        f('checkOut', tt('checkOut'), 'TIME', false, { fixed: true }),
        f('reason', tt('reason'), 'TEXTAREA', true),
        f('proof', tt('proof'), 'FILE')
      ]
    },
    {
      key: 'allowance',
      kind: 'CUSTOM',
      icon: 'money',
      color: '#059669',
      name: tt('allowance'),
      description: tt('allowanceDesc'),
      fields: [
        f('type', tt('allowanceType'), 'SELECT', true, {
          options: [
            tt('optTransport'),
            tt('optMeal'),
            tt('optPhone'),
            tt('optOther')
          ]
        }),
        f('amount', tt('amount'), 'AMOUNT', true, { currency: 'USD' }),
        f('date', tt('date'), 'DATE', true),
        f('reason', tt('reason'), 'TEXTAREA'),
        f('receipt', tt('receipt'), 'FILE')
      ]
    },
    {
      key: 'sport',
      kind: 'CUSTOM',
      icon: 'sport',
      color: '#EA580C',
      name: tt('sport'),
      description: tt('sportDesc'),
      fields: [
        f('activity', tt('activity'), 'SELECT', true, {
          options: [
            tt('optGym'),
            tt('optFootball'),
            tt('optSwimming'),
            tt('optRunning'),
            tt('optOther')
          ]
        }),
        f('period', tt('period'), 'DATE_RANGE', true),
        f('amount', tt('amount'), 'AMOUNT', true, { currency: 'USD' }),
        f('receipt', tt('receipt'), 'FILE', true)
      ]
    },
    {
      key: 'trip',
      kind: 'CUSTOM',
      icon: 'trip',
      color: '#2563EB',
      name: tt('trip'),
      description: tt('tripDesc'),
      fields: [
        f('destination', tt('destination'), 'TEXT', true),
        f('dates', tt('dates'), 'DATE_RANGE', true),
        f('purpose', tt('purpose'), 'TEXTAREA', true),
        f('transport', tt('transport'), 'SELECT', false, {
          options: [tt('optCar'), tt('optBus'), tt('optPlane'), tt('optOther')]
        }),
        f('advance', tt('advance'), 'AMOUNT', false, { currency: 'USD' })
      ]
    },
    {
      key: 'blank',
      kind: 'CUSTOM',
      icon: 'document',
      color: '#4F46E5',
      name: '',
      description: '',
      fields: [f('details', tt('details'), 'TEXTAREA', true)]
    }
  ];
}
