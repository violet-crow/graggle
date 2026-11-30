import {readFileSync} from 'node:fs';

const defaults = {
  'autoplay.enabled': 'Autoplay is on. I’ll play similar songs when the queue runs out.',
  'autoplay.disabled': 'Autoplay is off.',
  'tts.enabled': 'Spoken track announcements are on.',
  'tts.disabled': 'Spoken track announcements are off.',
  'pause.success': 'the stop-and-go light is now red',
  'play.single': 'u betcha, **{title}** added to the queue',
  'play.next': 'u betcha, **{title}** added to the front of the queue',
  'play.multiple': 'u betcha, **{title}** and {count} other songs were added to the queue',
};

type ResponseKey = keyof typeof defaults;

function placeholders(template: string): string[] {
  return Array.from(template.matchAll(/\{(\w+)\}/g), match => match[1]);
}

function loadOverrides(): Partial<Record<ResponseKey, string>> {
  const filename = process.env.GRAGGLE_RESPONSES_FILE;
  if (!filename) {
    return {};
  }

  try {
    const file: unknown = JSON.parse(readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
    if (!file || typeof file !== 'object' || Array.isArray(file)) {
      throw new Error('Expected a JSON object');
    }

    const valid: Partial<Record<ResponseKey, string>> = {};
    for (const key of Object.keys(defaults) as ResponseKey[]) {
      const value = (file as Record<string, unknown>)[key];
      if (value === undefined) {
        continue;
      }

      const expected = placeholders(defaults[key]).sort().join(',');
      if (typeof value === 'string' && value.trim() && placeholders(value).sort().join(',') === expected) {
        valid[key] = value;
      } else {
        console.warn(`Invalid Graggle response for ${key}. Using the default.`);
      }
    }

    return valid;
  } catch {
    console.warn('Could not load Graggle responses. Using the defaults.');
    return {};
  }
}

const overrides = loadOverrides();

export function responseText(key: ResponseKey, values: Record<string, string | number> = {}, suffix = ''): string {
  const render = (template: string) => template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name])) + suffix;
  const override = overrides[key];
  if (override !== undefined) {
    const rendered = render(override);
    if (rendered.length <= 2000) {
      return rendered;
    }
  }

  return render(defaults[key]);
}
