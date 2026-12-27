import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readBusinessProfileForm,
  readCustomerProfileForm,
} from '../src/services/profile-form.service.js';

test('customer form trims text and keeps supplied profile fields', () => {
  assert.deepEqual(readCustomerProfileForm({ name: '  Rafi  ', phone: ' 01712345678 ' }), {
    name: 'Rafi',
    phone: '01712345678',
  });
});

test('business form reads business details', () => {
  assert.deepEqual(readBusinessProfileForm({
    businessName: ' CaterPro Kitchen ',
    businessImage: '',
  }), {
    businessName: 'CaterPro Kitchen',
    businessImage: null,
  });
});

test('invalid form values return a readable error', () => {
  const isFormError = (error) => error.status === 400;
  assert.throws(() => readCustomerProfileForm(null), isFormError);
  assert.throws(() => readCustomerProfileForm({ image: 'not-a-url' }), isFormError);
  assert.throws(() => readBusinessProfileForm({ businessName: '' }), isFormError);
  assert.throws(() => readBusinessProfileForm({}), isFormError);
});
