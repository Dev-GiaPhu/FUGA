import test from 'node:test';
import assert from 'node:assert/strict';
import {themePresets,normalizeTheme,defaultTheme} from '../public/theme.mjs';
test('Mọi preset đều đạt tương phản sáng/tối và có tên duy nhất',()=>{assert.equal(new Set(themePresets.map(x=>x.label)).size,themePresets.length);for(const x of themePresets)assert.deepEqual(normalizeTheme(x.value),x.value);assert.deepEqual(themePresets[0].value,defaultTheme)});
