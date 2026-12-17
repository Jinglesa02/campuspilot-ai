const { getSupabaseAdmin } = require('../config/supabase');

async function findOrCreateProfile(supabase, user) {
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (profile) return profile;

  const newProfile = {
    id: user.id,
    email: user.email || '',
    full_name: user.user_metadata?.full_name || '',
    role: 'student',
  };
  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .upsert(newProfile, { onConflict: 'id', ignoreDuplicates: true })
    .select('*')
    .maybeSingle();
  if (insertError) throw insertError;
  if (inserted) return inserted;

  const { data: existing, error: existingError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();
  if (existingError) throw existingError;
  return existing;
}

async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ success: false, message: 'Authentication required', error: { code: 'UNAUTHENTICATED' } });

  let supabase;
  let user;
  try {
    supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) throw error || new Error('Invalid session');
    user = data.user;
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session', error: { code: 'UNAUTHENTICATED' } });
  }

  try {
    req.profile = await findOrCreateProfile(supabase, user);
    req.user = user;
    next();
  } catch (error) {
    console.error('Profile provisioning failed:', error.message);
    return res.status(500).json({ success: false, message: 'Could not load or create the user profile', error: { code: 'PROFILE_ERROR' } });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.profile.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions', error: { code: 'FORBIDDEN' } });
    }
    next();
  };
}

module.exports = { authenticate, requireRole, findOrCreateProfile };
