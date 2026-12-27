// Read the text entered in the profile form.
function readText(value, fieldName, minLength, maxLength) {
  if (typeof value !== 'string') {
    throw createFormError(fieldName + ' must be text.');
  }

  const text = value.trim();
  if (text.length < minLength || text.length > maxLength) {
    throw createFormError(
      fieldName + ' must be ' + minLength + ' to ' + maxLength + ' characters.',
    );
  }
  return text;
}

function createFormError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function readImageUrl(value, fieldName) {
  // An empty image field lets the form clear the previous image.
  if (value === '' || value === null) return null;
  const text = readText(value, fieldName, 1, 2000);
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error();
    return url.toString();
  } catch {
    throw createFormError(fieldName + ' must be an HTTP or HTTPS URL.');
  }
}

function readFormObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createFormError('Send profile details as a JSON object.');
  }
}

// These helpers prepare form values only. They do not read or update a user.
export function readCustomerProfileForm(body) {
  readFormObject(body);
  const profile = {};

  if (Object.hasOwn(body, 'name')) profile.name = readText(body.name, 'Name', 2, 100);
  if (Object.hasOwn(body, 'phone')) profile.phone = readText(body.phone, 'Phone', 8, 25);
  if (Object.hasOwn(body, 'address')) profile.address = readText(body.address, 'Address', 2, 300);
  if (Object.hasOwn(body, 'image')) profile.image = readImageUrl(body.image, 'Image');

  if (!Object.keys(profile).length) throw createFormError('Add a profile field to update.');
  return profile;
}

export function readBusinessProfileForm(body) {
  readFormObject(body);
  const profile = {};

  if (Object.hasOwn(body, 'businessName')) {
    profile.businessName = readText(body.businessName, 'Business name', 2, 120);
  }
  if (Object.hasOwn(body, 'businessDescription')) {
    profile.businessDescription = readText(body.businessDescription, 'Business description', 10, 1000);
  }
  if (Object.hasOwn(body, 'businessPhone')) {
    profile.businessPhone = readText(body.businessPhone, 'Business phone', 8, 25);
  }
  if (Object.hasOwn(body, 'businessAddress')) {
    profile.businessAddress = readText(body.businessAddress, 'Business address', 2, 300);
  }
  if (Object.hasOwn(body, 'businessImage')) {
    profile.businessImage = readImageUrl(body.businessImage, 'Business image');
  }

  if (!Object.keys(profile).length) throw createFormError('Add a business field to update.');
  return profile;
}
