const test = require('node:test');
const assert = require('node:assert/strict');
const { findOrCreateProfile } = require('../backend/src/middleware/auth');

test('missing profiles are created with student role regardless of auth metadata', async () => {
  let insertedProfile;
  const supabase = {
    from(table) {
      assert.equal(table, 'profiles');
      return {
        select() {
          return {
            eq(_column, id) {
              return {
                async maybeSingle() {
                  assert.equal(id, 'user-123');
                  return { data: null, error: null };
                },
              };
            },
          };
        },
        upsert(profile, options) {
          insertedProfile = profile;
          assert.deepEqual(options, { onConflict: 'id', ignoreDuplicates: true });
          return {
            select() {
              return {
                async maybeSingle() { return { data: profile, error: null }; },
              };
            },
          };
        },
      };
    },
  };

  const profile = await findOrCreateProfile(supabase, {
    id: 'user-123',
    email: 'student@example.com',
    user_metadata: { full_name: 'Student', role: 'admin' },
  });

  assert.equal(profile.role, 'student');
  assert.equal(insertedProfile.role, 'student');
});
