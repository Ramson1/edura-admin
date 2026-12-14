import { NextResponse } from 'next/server';
import {
  requireDevCaller,
  serviceClient,
  OWNER_EMAIL,
  DEV_EMAILS,
} from '@/src/utils/serverAdminAuth';

// Admin Accounts — developer-only management of dashboard administrators.
//
// A dashboard admin is an entry in edura_userauth backed by a Supabase Auth
// login. This route creates that login with a password supplied by the
// developer, keeps the role table in sync and removes both when an admin is
// deleted. Developer/super-admin accounts are intentionally never listed or
// editable here; they are managed through the developer role.
//
// Every handler is hard-gated with requireDevCaller (DEV_EMAILS or
// edura_devauth, with suspended accounts rejected) so a normal admin cannot
// call these endpoints even with a valid token.

const norm = (value: unknown) => String(value ?? '').trim().toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

type AuthUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, any>;
  created_at?: string;
  last_sign_in_at?: string;
  email_confirmed_at?: string;
};

type AdminRow = { id: number; email: string | null };

const prettyEmailName = (email: string) => {
  const local = email.split('@')[0].toLowerCase();
  if (['info', 'admin', 'administrator', 'support'].includes(local)) return 'Administrator';
  return email
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

async function listAuthUsers(admin: ReturnType<typeof serviceClient>) {
  const map = new Map<string, AuthUser>();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const users = (data?.users || []) as unknown as AuthUser[];
    for (const user of users) {
      if (user.email) map.set(norm(user.email), user);
    }
    if (users.length < 1000) break;
  }
  return map;
}

async function getDeveloperEmails(admin: ReturnType<typeof serviceClient>) {
  const set = new Set(DEV_EMAILS.map(norm));
  try {
    const { data } = await admin.from('edura_devauth').select('email');
    for (const row of (data || []) as { email?: string }[]) {
      if (row.email) set.add(norm(row.email));
    }
  } catch {
    /* edura_devauth is optional; the built-in developer list still applies */
  }
  return set;
}

async function getDisabledEmails(admin: ReturnType<typeof serviceClient>) {
  const set = new Set<string>();
  try {
    const { data } = await admin.from('edura_disabled_accounts').select('email');
    for (const row of (data || []) as { email?: string }[]) {
      if (row.email) set.add(norm(row.email));
    }
  } catch {
    /* table may not exist on older databases */
  }
  return set;
}

// Emails that already belong to a staff or student portal login. We use this
// to avoid deleting a staff/student login when an admin role is removed, and
// to prevent changing an email that another portal depends on.
async function getLinkedAccounts(admin: ReturnType<typeof serviceClient>) {
  const staff = new Map<string, string>();
  const students = new Set<string>();
  try {
    const { data } = await admin.from('edura_staff').select('email, name');
    for (const row of (data || []) as { email?: string; name?: string }[]) {
      if (row.email) staff.set(norm(row.email), String(row.name || '').trim());
    }
  } catch {
    /* table may not exist */
  }
  try {
    const { data } = await admin.from('edura_student').select('email');
    for (const row of (data || []) as { email?: string }[]) {
      if (row.email) students.add(norm(row.email));
    }
  } catch {
    /* email column may not exist on older databases */
  }
  return { staff, students };
}

async function findRoleRow(admin: ReturnType<typeof serviceClient>, email: string) {
  const { data, error } = await admin
    .from('edura_userauth')
    .select('id, email')
    .ilike('email', email)
    .maybeSingle();
  if (error) throw error;
  return (data || null) as AdminRow | null;
}

const errorMessage = (error: unknown, fallback: string) => {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error && 'message' in error) {
    return String((error as { message?: unknown }).message || fallback);
  }
  return fallback;
};

// GET /api/admin-accounts — list dashboard administrators with auth details.
export async function GET(request: Request) {
  try {
    const caller = await requireDevCaller(request);
    if (!caller) {
      return NextResponse.json({ error: 'Developer access required' }, { status: 403 });
    }

    const admin = serviceClient();
    const [{ data: roleRows, error: roleError }, authUsers, devEmails, disabledEmails, linked] =
      await Promise.all([
        admin.from('edura_userauth').select('id, email'),
        listAuthUsers(admin),
        getDeveloperEmails(admin),
        getDisabledEmails(admin),
        getLinkedAccounts(admin),
      ]);

    if (roleError) throw roleError;

    const owner = norm(OWNER_EMAIL);
    const admins = ((roleRows || []) as AdminRow[])
      .map((row) => ({ id: row.id, email: norm(row.email) }))
      .filter(
        (row) =>
          row.email &&
          row.email !== owner &&
          !devEmails.has(row.email) &&
          !disabledEmails.has(row.email),
      )
      .map((row) => {
        const authUser = authUsers.get(row.email);
        const metadata = authUser?.user_metadata || {};
        const linkedTo = linked.staff.has(row.email)
          ? 'staff'
          : linked.students.has(row.email)
            ? 'student'
            : null;
        const name = String(metadata.full_name || metadata.name || linked.staff.get(row.email) || '').trim();
        return {
          id: row.id,
          email: row.email,
          name,
          displayName: name || prettyEmailName(row.email),
          hasLogin: !!authUser,
          authUserId: authUser?.id || null,
          createdAt: authUser?.created_at || null,
          lastSignInAt: authUser?.last_sign_in_at || null,
          linkedTo,
        };
      })
      .sort((a, b) =>
        (a.name || a.email).localeCompare(b.name || b.email, undefined, { sensitivity: 'base' }),
      );

    return NextResponse.json({
      admins,
      caller: caller.email,
      count: admins.length,
    });
  } catch (error) {
    console.error('admin-accounts GET error:', error);
    return NextResponse.json(
      { error: errorMessage(error, 'Could not load admin accounts') },
      { status: 500 },
    );
  }
}

// POST /api/admin-accounts — create a dashboard administrator + login.
export async function POST(request: Request) {
  try {
    const caller = await requireDevCaller(request);
    if (!caller) {
      return NextResponse.json({ error: 'Developer access required' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({} as any));
    const name = String(body?.name || '').trim();
    const email = norm(body?.email);
    const password = String(body?.password || '');

    if (!name) return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
    }
    if (password.length < MIN_PASSWORD) {
      return NextResponse.json(
        { error: `Password must be at least ${MIN_PASSWORD} characters` },
        { status: 400 },
      );
    }

    const admin = serviceClient();
    const [devEmails, disabledEmails, linked, authUsers] = await Promise.all([
      getDeveloperEmails(admin),
      getDisabledEmails(admin),
      getLinkedAccounts(admin),
      listAuthUsers(admin),
    ]);

    if (email === norm(OWNER_EMAIL) || devEmails.has(email)) {
      return NextResponse.json(
        { error: 'Developer accounts are managed separately and cannot be created here' },
        { status: 400 },
      );
    }
    if (disabledEmails.has(email)) {
      return NextResponse.json(
        { error: 'This email is suspended. Restore it from Roles & Access first.' },
        { status: 409 },
      );
    }
    if (linked.staff.has(email) || linked.students.has(email)) {
      return NextResponse.json(
        {
          error:
            'This email already belongs to a staff or student portal account. Use a different email for the new admin.',
        },
        { status: 409 },
      );
    }
    if (authUsers.has(email)) {
      return NextResponse.json(
        { error: 'A login already exists for this email. Use a different email or manage that account.' },
        { status: 409 },
      );
    }

    const existingRole = await findRoleRow(admin, email);
    if (existingRole) {
      return NextResponse.json({ error: 'This email is already an administrator' }, { status: 409 });
    }

    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { email, full_name: name, role: 'admin' },
    });

    if (created.error || !created.data?.user) {
      const message = errorMessage(created.error, 'Could not create the login');
      return NextResponse.json(
        { error: message.includes('already') ? 'A login already exists for this email' : message },
        { status: 400 },
      );
    }

    const { data: roleRow, error: roleError } = await admin
      .from('edura_userauth')
      .insert({ email })
      .select('id, email')
      .single();

    if (roleError) {
      // Roll back the orphaned login so the email can be retried cleanly.
      try {
        await admin.auth.admin.deleteUser(created.data.user.id);
      } catch {
        /* best effort */
      }
      return NextResponse.json(
        { error: 'Failed to save the admin role: ' + roleError.message },
        { status: 500 },
      );
    }

    return NextResponse.json({
      admin: {
        id: (roleRow as AdminRow)?.id,
        email,
        name,
        displayName: name,
        hasLogin: true,
        authUserId: created.data.user.id,
        linkedTo: null,
      },
    });
  } catch (error) {
    console.error('admin-accounts POST error:', error);
    return NextResponse.json(
      { error: errorMessage(error, 'Could not create the admin account') },
      { status: 500 },
    );
  }
}

// PATCH /api/admin-accounts — update an administrator's name, email or password.
export async function PATCH(request: Request) {
  try {
    const caller = await requireDevCaller(request);
    if (!caller) {
      return NextResponse.json({ error: 'Developer access required' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({} as any));
    const originalEmail = norm(body?.originalEmail);
    const name = String(body?.name || '').trim();
    const email = norm(body?.email);
    const password = String(body?.password || '');

    if (!originalEmail) {
      return NextResponse.json({ error: 'Original email is required' }, { status: 400 });
    }
    if (!name) return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
    }
    if (password && password.length < MIN_PASSWORD) {
      return NextResponse.json(
        { error: `Password must be at least ${MIN_PASSWORD} characters` },
        { status: 400 },
      );
    }

    const admin = serviceClient();
    const roleRow = await findRoleRow(admin, originalEmail);
    if (!roleRow) {
      return NextResponse.json({ error: 'Administrator not found' }, { status: 404 });
    }

    const [devEmails, disabledEmails, linked, authUsers] = await Promise.all([
      getDeveloperEmails(admin),
      getDisabledEmails(admin),
      getLinkedAccounts(admin),
      listAuthUsers(admin),
    ]);

    const owner = norm(OWNER_EMAIL);
    if (originalEmail === owner || devEmails.has(originalEmail)) {
      return NextResponse.json(
        { error: 'Developer accounts are managed separately and cannot be edited here' },
        { status: 403 },
      );
    }
    if (email === owner || devEmails.has(email)) {
      return NextResponse.json(
        { error: 'An administrator cannot be changed into a developer account here' },
        { status: 400 },
      );
    }

    const authUser = authUsers.get(originalEmail);
    if (!authUser) {
      return NextResponse.json(
        { error: 'This admin has no login account. Delete it and create a new administrator.' },
        { status: 409 },
      );
    }

    const emailChanged = email !== originalEmail;
    if (emailChanged) {
      if (linked.staff.has(originalEmail) || linked.students.has(originalEmail)) {
        return NextResponse.json(
          {
            error:
              'This email is linked to a staff or student portal account. Change it from that account instead.',
          },
          { status: 409 },
        );
      }
      if (disabledEmails.has(email)) {
        return NextResponse.json(
          { error: 'The new email is suspended. Restore it from Roles & Access first.' },
          { status: 409 },
        );
      }
      if (linked.staff.has(email) || linked.students.has(email)) {
        return NextResponse.json(
          { error: 'The new email already belongs to a staff or student portal account' },
          { status: 409 },
        );
      }
      const existingLogin = authUsers.get(email);
      if (existingLogin && existingLogin.id !== authUser.id) {
        return NextResponse.json({ error: 'A login already exists for the new email' }, { status: 409 });
      }
      const existingRole = await findRoleRow(admin, email);
      if (existingRole && existingRole.id !== roleRow.id) {
        return NextResponse.json({ error: 'The new email is already an administrator' }, { status: 409 });
      }
    }

    const metadata: Record<string, any> = {
      ...(authUser.user_metadata || {}),
      email,
      full_name: name,
      role: 'admin',
    };
    const updates: Record<string, any> = { user_metadata: metadata };
    if (emailChanged) {
      updates.email = email;
      updates.email_confirm = true;
    }
    if (password) updates.password = password;

    const { error: authError } = await admin.auth.admin.updateUserById(authUser.id, updates);
    if (authError) {
      return NextResponse.json(
        { error: 'Could not update the login: ' + authError.message },
        { status: 400 },
      );
    }

    if (emailChanged) {
      const { error: roleError } = await admin
        .from('edura_userauth')
        .update({ email })
        .eq('id', roleRow.id);
      if (roleError) {
        // Put the login email back if the role table could not be updated.
        try {
          await admin.auth.admin.updateUserById(authUser.id, {
            email: originalEmail,
            email_confirm: true,
          });
        } catch {
          /* best effort */
        }
        return NextResponse.json(
          { error: 'Failed to update the admin role: ' + roleError.message },
          { status: 500 },
        );
      }
    }

    return NextResponse.json({
      admin: {
        id: roleRow.id,
        email,
        name,
        displayName: name,
        hasLogin: true,
        authUserId: authUser.id,
        linkedTo: linked.staff.has(email)
          ? 'staff'
          : linked.students.has(email)
            ? 'student'
            : null,
      },
    });
  } catch (error) {
    console.error('admin-accounts PATCH error:', error);
    return NextResponse.json(
      { error: errorMessage(error, 'Could not update the admin account') },
      { status: 500 },
    );
  }
}

// DELETE /api/admin-accounts — remove dashboard access (and the login when it
// is not shared with a staff/student portal account).
export async function DELETE(request: Request) {
  try {
    const caller = await requireDevCaller(request);
    if (!caller) {
      return NextResponse.json({ error: 'Developer access required' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({} as any));
    const email = norm(body?.email);
    if (!email) return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    if (email === norm(caller.email)) {
      return NextResponse.json({ error: 'You cannot delete your own account here' }, { status: 400 });
    }

    const admin = serviceClient();
    const roleRow = await findRoleRow(admin, email);
    if (!roleRow) {
      return NextResponse.json({ error: 'Administrator not found' }, { status: 404 });
    }

    const [devEmails, linked, authUsers] = await Promise.all([
      getDeveloperEmails(admin),
      getLinkedAccounts(admin),
      listAuthUsers(admin),
    ]);

    if (email === norm(OWNER_EMAIL) || devEmails.has(email)) {
      return NextResponse.json(
        { error: 'Developer accounts are managed separately and cannot be deleted here' },
        { status: 403 },
      );
    }

    const { error: roleError } = await admin.from('edura_userauth').delete().eq('id', roleRow.id);
    if (roleError) {
      return NextResponse.json(
        { error: 'Failed to remove the admin role: ' + roleError.message },
        { status: 500 },
      );
    }

    const authUser = authUsers.get(email);
    const sharedLogin = linked.staff.has(email) || linked.students.has(email);
    let warning = '';

    if (authUser) {
      if (sharedLogin) {
        warning =
          'Dashboard access was removed, but the staff/student portal login was kept because it belongs to another account.';
      } else {
        try {
          await admin.auth.admin.signOut(authUser.id);
        } catch {
          /* best effort */
        }
        const { error: deleteError } = await admin.auth.admin.deleteUser(authUser.id);
        if (deleteError) {
          warning =
            'Dashboard access was removed, but the login could not be deleted: ' +
            deleteError.message;
        }
      }
    }

    // Keep the disabled registry clean if a stale snapshot exists.
    try {
      await admin.from('edura_disabled_accounts').delete().ilike('email', email);
    } catch {
      /* optional table */
    }

    return NextResponse.json({ deleted: true, email, ...(warning ? { warning } : {}) });
  } catch (error) {
    console.error('admin-accounts DELETE error:', error);
    return NextResponse.json(
      { error: errorMessage(error, 'Could not delete the admin account') },
      { status: 500 },
    );
  }
}
