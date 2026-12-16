import express from 'express';
import {
  queryAll,
  queryOne,
  execSql,
  withTransaction,
  toMysqlDatetime,
} from '../db.mjs';
import {
  asyncHandler,
  extractBearer,
  getValidSession,
  getUserRowById,
  buildUserProfile,
  buildAdminProfile,
  getActiveStaffSuspension,
  adminHasPermission,
  buildAllPermissions,
  normalizePermissions,
  apiRateLimiter,
  recordAdminLog,
  getRoleChannelPermissionsMap,
  getViewerChannelPermission,
} from '../helpers.mjs';

const router = express.Router();

const ALLOWED_REACTIONS = new Set(['💀', '🕯️', '👁️', '🩸', '🔥', '🖤']);
const HORROR_GENRES = new Set([
  'Paranormal',
  'Psychologique',
  'Urbex / Liminal',
  'Found Footage',
  'Survie / Slasher',
  'Body Horror',
]);
const HORROR_INTENSITIES = new Set(['Tension', 'Angoissant', 'Extrême']);

const communitySseClients = new Set();

export function broadcastCommunityEvent(event, payload) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const clientRes of communitySseClients) {
    try {
      clientRes.write(frame);
    } catch {
      communitySseClients.delete(clientRes);
    }
  }
}

async function resolveRolePermissionsById(roleId) {
  const row = await queryOne(
    'SELECT id, is_founder, permissions_json FROM staff_roles WHERE id = ?',
    [roleId || 'membre']
  );
  if (!row) return { is_founder: false, permissions: buildAllPermissions(false) };
  return {
    is_founder: Boolean(row.is_founder),
    permissions: normalizePermissions(row.permissions_json, Boolean(row.is_founder)),
  };
}

async function resolveAnyCommunityActor(req) {
  const token = extractBearer(req);
  if (!token) return null;

  const adminSession = await getValidSession(token, 'admin');
  if (adminSession) {
    const adminRow = await queryOne(
      'SELECT id, email, name, role_id, recovery_key_hash, recovery_key_updated_at, created_at FROM admins WHERE id = ?',
      [adminSession.user_id]
    );
    if (!adminRow) return null;
    if (await getActiveStaffSuspension(adminRow.id)) return null;
    const profile = await buildAdminProfile(adminRow);
    return {
      actor_type: 'admin',
      actor_id: profile.id,
      name: profile.name,
      role_id: profile.role_id,
      role_name: profile.role_name,
      is_founder: Boolean(profile.is_founder),
      is_suspended: false,
      can_manage_channels: Boolean(
        profile.is_founder || adminHasPermission(profile, 'channels_manage')
      ),
      can_moderate: Boolean(
        profile.is_founder ||
          adminHasPermission(profile, 'players_manage') ||
          adminHasPermission(profile, 'tickets_delete') ||
          adminHasPermission(profile, 'roles_manage')
      ),
    };
  }

  const userSession = await getValidSession(token, 'user');
  if (userSession) {
    const rawUser = await getUserRowById(userSession.user_id);
    if (!rawUser || !rawUser.is_verified) return null;
    const profile = await buildUserProfile(rawUser, false);
    const roleMeta = await resolveRolePermissionsById(profile.role_id || 'membre');
    const perms = roleMeta.permissions;
    const isSuspended = Boolean(profile.is_suspended);
    return {
      actor_type: 'user',
      actor_id: profile.id,
      name: profile.pseudo,
      role_id: profile.role_id || 'membre',
      role_name: profile.role_name || 'Membre',
      is_founder: Boolean(roleMeta.is_founder),
      is_suspended: isSuspended,
      can_manage_channels: !isSuspended && Boolean(roleMeta.is_founder || perms.channels_manage),
      can_moderate:
        !isSuspended &&
        Boolean(
          roleMeta.is_founder ||
            perms.players_manage ||
            perms.tickets_delete ||
            perms.roles_manage
        ),
    };
  }

  return null;
}

async function resolveAuthorsBatch(records) {
  const adminIds = new Set();
  const userIds = new Set();
  const fallbackRoleIds = new Set(['membre']);

  for (const rec of records) {
    if (!rec) continue;
    if (rec.author_role_id) fallbackRoleIds.add(String(rec.author_role_id));
    const numericId = Number(rec.author_id);
    if (!Number.isInteger(numericId) || numericId <= 0) continue;
    if (rec.author_type === 'admin') {
      adminIds.add(numericId);
    } else if (rec.author_type === 'user') {
      userIds.add(numericId);
    }
  }

  const adminIdList = Array.from(adminIds);
  const userIdList = Array.from(userIds);
  const roleIdList = Array.from(fallbackRoleIds);

  const [adminRows, userRows, roleRows] = await Promise.all([
    adminIdList.length > 0
      ? queryAll(
          `SELECT a.id, a.name, a.role_id, r.name AS role_name, r.name_html AS role_name_html, r.is_founder AS is_founder
           FROM admins a
           LEFT JOIN staff_roles r ON r.id = a.role_id
           WHERE a.id IN (?)`,
          [adminIdList]
        )
      : Promise.resolve([]),
    userIdList.length > 0
      ? queryAll(
          `SELECT u.id, u.pseudo, COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') AS role_id,
                  r.name AS role_name, r.name_html AS role_name_html, r.is_founder AS is_founder
           FROM users u
           LEFT JOIN staff_roles r ON r.id = COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre')
           WHERE u.id IN (?)`,
          [userIdList]
        )
      : Promise.resolve([]),
    roleIdList.length > 0
      ? queryAll(
          'SELECT id, name, name_html, is_founder FROM staff_roles WHERE id IN (?)',
          [roleIdList]
        )
      : Promise.resolve([]),
  ]);

  const adminMap = new Map(adminRows.map((r) => [Number(r.id), r]));
  const userMap = new Map(userRows.map((r) => [Number(r.id), r]));
  const roleMap = new Map(roleRows.map((r) => [String(r.id), r]));

  return (authorType, authorId, fallbackName, fallbackRoleId) => {
    const idNum = Number(authorId);
    if (authorType === 'admin' && adminMap.has(idNum)) {
      const row = adminMap.get(idNum);
      return {
        author_name: row.name || fallbackName,
        role_id: row.role_id || fallbackRoleId,
        role_name: row.role_name || 'Staff',
        role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
        is_founder: Boolean(row.is_founder),
      };
    }
    if (authorType === 'user' && userMap.has(idNum)) {
      const row = userMap.get(idNum);
      return {
        author_name: row.pseudo || fallbackName,
        role_id: row.role_id || fallbackRoleId,
        role_name: row.role_name || 'Membre',
        role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
        is_founder: Boolean(row.is_founder),
      };
    }
    const roleRow = roleMap.get(String(fallbackRoleId || 'membre'));
    return {
      author_name: fallbackName,
      role_id: fallbackRoleId || 'membre',
      role_name: roleRow?.name || 'Membre',
      role_name_html: typeof roleRow?.name_html === 'string' ? roleRow.name_html : '',
      is_founder: Boolean(roleRow?.is_founder),
    };
  };
}

async function hydrateSocialPostsBatch(postRows, viewerActor) {
  if (!Array.isArray(postRows) || postRows.length === 0) {
    return [];
  }

  const postIds = postRows.map((p) => Number(p.id)).filter((id) => Number.isInteger(id) && id > 0);
  if (postIds.length === 0) return [];

  const [optionRows, voteRows, reactionRows, replyRows] = await Promise.all([
    queryAll(
      'SELECT id, post_id, label, sort_order FROM social_poll_options WHERE post_id IN (?) ORDER BY sort_order ASC, id ASC',
      [postIds]
    ),
    queryAll(
      'SELECT post_id, option_id, voter_type, voter_id FROM social_poll_votes WHERE post_id IN (?)',
      [postIds]
    ),
    queryAll(
      'SELECT post_id, emoji, actor_type, actor_id FROM social_post_reactions WHERE post_id IN (?)',
      [postIds]
    ),
    queryAll(
      'SELECT id, post_id, author_type, author_id, author_name, author_role_id, content, created_at FROM social_post_replies WHERE post_id IN (?) ORDER BY id ASC',
      [postIds]
    ),
  ]);

  const getAuthorMeta = await resolveAuthorsBatch([...postRows, ...replyRows]);

  const optionsByPost = new Map();
  for (const opt of optionRows) {
    const pid = Number(opt.post_id);
    if (!optionsByPost.has(pid)) optionsByPost.set(pid, []);
    optionsByPost.get(pid).push(opt);
  }

  const voteCountsByPost = new Map();
  const viewerVoteByPost = new Map();
  for (const v of voteRows) {
    const pid = Number(v.post_id);
    const oid = Number(v.option_id);
    if (!voteCountsByPost.has(pid)) voteCountsByPost.set(pid, new Map());
    const counts = voteCountsByPost.get(pid);
    counts.set(oid, (counts.get(oid) || 0) + 1);
    if (
      viewerActor &&
      v.voter_type === viewerActor.actor_type &&
      Number(v.voter_id) === Number(viewerActor.actor_id)
    ) {
      viewerVoteByPost.set(pid, oid);
    }
  }

  const reactionsByPost = new Map();
  for (const rr of reactionRows) {
    const pid = Number(rr.post_id);
    if (!reactionsByPost.has(pid)) reactionsByPost.set(pid, new Map());
    const rMap = reactionsByPost.get(pid);
    if (!rMap.has(rr.emoji)) {
      rMap.set(rr.emoji, { emoji: rr.emoji, count: 0, reacted: false });
    }
    const entry = rMap.get(rr.emoji);
    entry.count += 1;
    if (
      viewerActor &&
      rr.actor_type === viewerActor.actor_type &&
      Number(rr.actor_id) === Number(viewerActor.actor_id)
    ) {
      entry.reacted = true;
    }
  }

  const repliesByPost = new Map();
  for (const rep of replyRows) {
    const pid = Number(rep.post_id);
    if (!repliesByPost.has(pid)) repliesByPost.set(pid, []);
    const repMeta = getAuthorMeta(
      rep.author_type,
      rep.author_id,
      rep.author_name,
      rep.author_role_id
    );
    repliesByPost.get(pid).push({
      id: rep.id,
      post_id: rep.post_id,
      author_type: rep.author_type,
      author_id: rep.author_id,
      author_name: repMeta.author_name,
      role_id: repMeta.role_id,
      role_name: repMeta.role_name,
      role_name_html: repMeta.role_name_html,
      is_founder: repMeta.is_founder,
      content: rep.content,
      created_at: rep.created_at,
    });
  }

  return postRows.map((postRow) => {
    const pid = Number(postRow.id);
    const authorMeta = getAuthorMeta(
      postRow.author_type,
      postRow.author_id,
      postRow.author_name,
      postRow.author_role_id
    );
    const opts = optionsByPost.get(pid) || [];
    const counts = voteCountsByPost.get(pid) || new Map();
    let totalVotes = 0;
    const pollOptions = opts.map((opt) => {
      const votes = counts.get(Number(opt.id)) || 0;
      totalVotes += votes;
      return {
        id: opt.id,
        label: opt.label,
        votes,
      };
    });
    const rMap = reactionsByPost.get(pid);

    return {
      id: postRow.id,
      channel_id: postRow.channel_id,
      author_type: postRow.author_type,
      author_id: postRow.author_id,
      author_name: authorMeta.author_name,
      role_id: authorMeta.role_id,
      role_name: authorMeta.role_name,
      role_name_html: authorMeta.role_name_html,
      is_founder: authorMeta.is_founder,
      title: postRow.title || '',
      content: postRow.content,
      horror_genre: postRow.horror_genre || '',
      horror_intensity: postRow.horror_intensity || '',
      is_pinned: Boolean(postRow.is_pinned),
      is_locked: Boolean(postRow.is_locked),
      poll_options: pollOptions,
      total_votes: totalVotes,
      viewer_vote_option_id: viewerVoteByPost.get(pid) ?? null,
      reactions: rMap ? Array.from(rMap.values()) : [],
      replies: repliesByPost.get(pid) || [],
      created_at: postRow.created_at,
    };
  });
}

async function hydrateSocialPost(postRow, viewerActor) {
  const rows = await hydrateSocialPostsBatch([postRow], viewerActor);
  return rows[0] || null;
}

function toPublicBroadcastPost(post) {
  if (!post) return post;
  return {
    ...post,
    viewer_vote_option_id: null,
    reactions: Array.isArray(post.reactions)
      ? post.reactions.map((r) => ({ ...r, reacted: false }))
      : [],
  };
}

async function resolveAuthorDisplay(authorType, authorId, fallbackName, fallbackRoleId) {
  const resolver = await resolveAuthorsBatch([
    {
      author_type: authorType,
      author_id: authorId,
      author_name: fallbackName,
      author_role_id: fallbackRoleId,
    },
  ]);
  return resolver(authorType, authorId, fallbackName, fallbackRoleId);
}

router.get('/api/community/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }
  res.write('event: connected\ndata: {"ok":true}\n\n');
  communitySseClients.add(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      communitySseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    communitySseClients.delete(res);
  });
});

router.get(
  '/api/community/overview',
  asyncHandler(async (req, res) => {
    const viewerActor = await resolveAnyCommunityActor(req);
    const viewerRoleId = viewerActor?.role_id || 'membre';
    const viewerIsFounder = Boolean(viewerActor?.actor_type === 'admin' && viewerActor?.is_founder);

    const [permMap, rawChannels, staffRows, userRows, verifiedRow, adminsRow, activeSessRow] =
      await Promise.all([
        getRoleChannelPermissionsMap(viewerRoleId, viewerIsFounder),
        queryAll(
          `SELECT c.id, c.category, c.name, c.description, c.channel_type, c.is_horror,
                  COALESCE(c.is_closed, 0) AS is_closed,
                  COALESCE(c.closed_reason, '') AS closed_reason,
                  COALESCE(c.closed_by_name, '') AS closed_by_name,
                  c.closed_at,
                  c.sort_order,
                  (SELECT COUNT(*) FROM social_posts p WHERE p.channel_id = c.id) AS posts_count
           FROM social_channels c
           ORDER BY c.sort_order ASC`
        ),
        queryAll(
          `SELECT a.id, a.name, a.role_id, r.name AS role_name, r.name_html AS role_name_html,
                  r.is_founder AS is_founder, COALESCE(r.sort_order, 99) AS role_sort
           FROM admins a
           LEFT JOIN staff_roles r ON r.id = a.role_id
           ORDER BY role_sort ASC, a.id ASC`
        ),
        queryAll(
          `SELECT u.id, u.pseudo AS name, COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') AS role_id,
                  r.name AS role_name, r.name_html AS role_name_html,
                  r.is_founder AS is_founder, COALESCE(r.sort_order, 99) AS role_sort
           FROM users u
           LEFT JOIN staff_roles r ON r.id = COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre')
           WHERE u.is_verified = 1 AND u.is_suspended = 0
           ORDER BY role_sort ASC, u.id DESC
           LIMIT 100`
        ),
        queryOne('SELECT COUNT(*) AS count FROM users WHERE is_verified = 1'),
        queryOne('SELECT COUNT(*) AS count FROM admins'),
        queryOne(
          "SELECT COUNT(DISTINCT CONCAT(user_id, '-', role)) AS count FROM sessions WHERE expires_at > ?",
          [Date.now()]
        ),
      ]);

    const channels = rawChannels
      .map((ch) => {
        const perm = permMap.get(ch.id) || { can_view: true, can_send: Boolean(viewerActor) };
        return {
          ...ch,
          is_horror: Boolean(ch.is_horror),
          is_closed: Boolean(ch.is_closed),
          posts_count: Number(ch.posts_count || 0),
          can_view: perm.can_view,
          can_send: Boolean(viewerActor) && perm.can_send,
        };
      })
      .filter((ch) => ch.can_view);

    const staffMembers = staffRows.map((row) => ({
      key: `admin-${row.id}`,
      name: row.name || 'Staff',
      role_id: row.role_id,
      role_name: row.role_name || 'Staff',
      role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
      is_founder: Boolean(row.is_founder),
      is_staff: true,
      role_sort: Number(row.role_sort || 99),
    }));

    const userMembers = userRows.map((row) => ({
      key: `user-${row.id}`,
      name: row.name,
      role_id: row.role_id,
      role_name: row.role_name || 'Membre',
      role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
      is_founder: Boolean(row.is_founder),
      is_staff: false,
      role_sort: Number(row.role_sort || 99),
    }));

    const members = [...staffMembers, ...userMembers].sort((a, b) => {
      if (a.role_sort !== b.role_sort) return a.role_sort - b.role_sort;
      if (a.is_staff !== b.is_staff) return a.is_staff ? -1 : 1;
      return String(a.name).localeCompare(String(b.name), 'fr');
    });

    const totalVerifiedUsers = Number(verifiedRow?.count || 0);
    const totalAdmins = Number(adminsRow?.count || 0);
    const activeSessions = Number(activeSessRow?.count || 0);

    res.json({
      server: {
        name: 'Nocturna',
        subtitle: 'Communauté Fan d’Horreur',
        members_count: totalVerifiedUsers + totalAdmins,
        active_count: Math.max(activeSessions, staffMembers.length > 0 ? 1 : 0),
      },
      channels,
      members,
      viewer: {
        can_manage_channels: Boolean(viewerActor?.can_manage_channels),
        can_moderate: Boolean(viewerActor?.can_moderate),
      },
    });
  })
);

router.get(
  '/api/community/channels/:channelId/posts',
  asyncHandler(async (req, res) => {
    const channelId = String(req.params.channelId || '').trim();
    const [channel, viewerActor] = await Promise.all([
      queryOne(
        `SELECT id, category, name, description, channel_type, is_horror,
                COALESCE(is_closed, 0) AS is_closed,
                COALESCE(closed_reason, '') AS closed_reason,
                COALESCE(closed_by_name, '') AS closed_by_name,
                closed_at,
                sort_order
         FROM social_channels WHERE id = ?`,
        [channelId]
      ),
      resolveAnyCommunityActor(req),
    ]);

    if (!channel) {
      return res.status(404).json({ error: 'Salon introuvable.' });
    }

    const perm = await getViewerChannelPermission(
      channelId,
      viewerActor ? { type: viewerActor.actor_type, role_id: viewerActor.role_id, is_founder: viewerActor.is_founder } : null
    );
    if (!perm.can_view) {
      return res.status(403).json({
        error: 'Ce salon est invisible ou restreint pour votre rôle.',
        channel_forbidden: true,
      });
    }

    const postRows = await queryAll(
      `SELECT * FROM social_posts
       WHERE channel_id = ?
       ORDER BY is_pinned DESC, id DESC
       LIMIT 60`,
      [channelId]
    );

    const hydratedPosts = await hydrateSocialPostsBatch(postRows, viewerActor);

    res.json({
      channel: {
        ...channel,
        is_horror: Boolean(channel.is_horror),
        is_closed: Boolean(channel.is_closed),
        can_view: perm.can_view,
        can_send: Boolean(viewerActor) && perm.can_send,
      },
      posts: hydratedPosts,
      viewer: {
        can_manage_channels: Boolean(viewerActor?.can_manage_channels),
        can_moderate: Boolean(viewerActor?.can_moderate),
        can_send_in_channel: Boolean(viewerActor) && perm.can_send,
      },
    });
  })
);

router.patch(
  '/api/community/channels/:channelId/status',
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor) {
      return res.status(401).json({ error: 'Connexion requise.' });
    }
    if (!actor.can_manage_channels) {
      return res.status(403).json({
        error: `Accès refusé : votre rôle « ${actor.role_name} » n’a pas la permission de fermer ou rouvrir les salons.`,
      });
    }

    const channelId = String(req.params.channelId || '').trim();
    const channel = await queryOne(
      'SELECT id, name, category, description, channel_type, is_horror, sort_order FROM social_channels WHERE id = ?',
      [channelId]
    );
    if (!channel) {
      return res.status(404).json({ error: 'Salon introuvable.' });
    }

    const isClosed = Boolean(req.body?.is_closed);
    const closedReason = isClosed
      ? typeof req.body?.closed_reason === 'string'
        ? req.body.closed_reason.trim().slice(0, 220)
        : ''
      : '';
    const closedByName = isClosed ? actor.name : '';
    const closedAt = isClosed ? toMysqlDatetime(new Date()) : null;

    await execSql(
      `UPDATE social_channels
       SET is_closed = ?, closed_reason = ?, closed_by_name = ?, closed_at = ?
       WHERE id = ?`,
      [isClosed ? 1 : 0, closedReason, closedByName, closedAt, channelId]
    );

    if (actor.actor_type === 'admin') {
      await recordAdminLog(
        { admin: { id: actor.actor_id, name: actor.name, role_name: actor.role_name } },
        'staff',
        isClosed ? `Fermeture du salon #${channel.name}` : `Réouverture du salon #${channel.name}`,
        closedReason || ''
      );
    }

    const updatedChannel = await queryOne(
      `SELECT id, category, name, description, channel_type, is_horror,
              COALESCE(is_closed, 0) AS is_closed,
              COALESCE(closed_reason, '') AS closed_reason,
              COALESCE(closed_by_name, '') AS closed_by_name,
              closed_at,
              sort_order
       FROM social_channels WHERE id = ?`,
      [channelId]
    );

    const payloadChannel = {
      ...updatedChannel,
      is_horror: Boolean(updatedChannel.is_horror),
      is_closed: Boolean(updatedChannel.is_closed),
    };

    broadcastCommunityEvent('channel:status', { channel: payloadChannel });
    res.json({ channel: payloadChannel });
  })
);

router.post(
  '/api/community/channels/:channelId/posts',
  apiRateLimiter,
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor) {
      return res.status(401).json({ error: 'Connectez-vous à votre compte pour publier dans ce salon.' });
    }
    if (actor.is_suspended) {
      return res.status(403).json({ error: 'Votre compte est actuellement suspendu.' });
    }

    const channelId = String(req.params.channelId || '').trim();
    const channel = await queryOne(
      'SELECT id, is_horror, COALESCE(is_closed, 0) AS is_closed FROM social_channels WHERE id = ?',
      [channelId]
    );
    if (!channel) {
      return res.status(404).json({ error: 'Salon introuvable.' });
    }

    const perm = await getViewerChannelPermission(channelId, {
      type: actor.actor_type,
      role_id: actor.role_id,
      is_founder: actor.is_founder,
    });
    if (!perm.can_view) {
      return res.status(403).json({ error: 'Vous n’avez pas accès à ce salon.' });
    }
    if (!perm.can_send) {
      return res.status(403).json({
        error: `Votre rôle « ${actor.role_name} » est en lecture seule dans ce salon.`,
      });
    }
    if (channel.is_closed && !actor.can_manage_channels) {
      return res.status(403).json({ error: 'Ce salon est actuellement fermé.' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const rawGenre = typeof req.body?.horror_genre === 'string' ? req.body.horror_genre.trim() : '';
    const rawIntensity =
      typeof req.body?.horror_intensity === 'string' ? req.body.horror_intensity.trim() : '';
    const horrorGenre = channel.is_horror && HORROR_GENRES.has(rawGenre) ? rawGenre : '';
    const horrorIntensity =
      channel.is_horror && HORROR_INTENSITIES.has(rawIntensity) ? rawIntensity : '';

    if (content.length < 4 || content.length > 2000) {
      return res.status(400).json({ error: 'Le message doit contenir entre 4 et 2000 caractères.' });
    }

    const rawOptions = Array.isArray(req.body?.poll_options) ? req.body.poll_options : [];
    const cleanOptions = rawOptions
      .map((o) => (typeof o === 'string' ? o.trim().slice(0, 100) : ''))
      .filter((o) => o.length >= 2);
    if (rawOptions.length > 0 && (cleanOptions.length < 2 || cleanOptions.length > 5)) {
      return res.status(400).json({
        error: 'Un scénario à choix multiples doit proposer entre 2 et 5 choix valides.',
      });
    }

    const createdPostId = await withTransaction(async (conn) => {
      const insertRes = await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          channelId,
          actor.actor_type,
          actor.actor_id,
          actor.name,
          actor.role_id,
          title,
          content,
          horrorGenre,
          horrorIntensity,
        ],
        conn
      );
      const postId = insertRes.insertId;
      for (let idx = 0; idx < cleanOptions.length; idx += 1) {
        await execSql(
          'INSERT INTO social_poll_options (post_id, label, sort_order) VALUES (?, ?, ?)',
          [postId, cleanOptions[idx], idx + 1],
          conn
        );
      }
      return postId;
    });

    const row = await queryOne('SELECT * FROM social_posts WHERE id = ?', [createdPostId]);
    const hydratedPost = await hydrateSocialPost(row, actor);
    broadcastCommunityEvent('post:created', {
      channel_id: channelId,
      post: toPublicBroadcastPost(hydratedPost),
    });

    res.status(201).json({ post: hydratedPost });
  })
);

router.post(
  '/api/community/posts/:postId/replies',
  apiRateLimiter,
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor) {
      return res.status(401).json({ error: 'Connectez-vous pour répondre dans ce salon.' });
    }
    if (actor.is_suspended) {
      return res.status(403).json({ error: 'Votre compte est actuellement suspendu.' });
    }

    const postId = Number(req.params.postId);
    const postRow = Number.isInteger(postId)
      ? await queryOne(
          `SELECT p.*, COALESCE(c.is_closed, 0) AS channel_closed
           FROM social_posts p
           JOIN social_channels c ON c.id = p.channel_id
           WHERE p.id = ?`,
          [postId]
        )
      : null;
    if (!postRow) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }

    const perm = await getViewerChannelPermission(postRow.channel_id, {
      type: actor.actor_type,
      role_id: actor.role_id,
      is_founder: actor.is_founder,
    });
    if (!perm.can_view) {
      return res.status(403).json({ error: 'Vous n’avez pas accès à ce salon.' });
    }
    if (!perm.can_send) {
      return res.status(403).json({
        error: `Votre rôle « ${actor.role_name} » est en lecture seule dans ce salon.`,
      });
    }
    if (postRow.channel_closed && !actor.can_manage_channels) {
      return res.status(403).json({ error: 'Ce salon est actuellement fermé.' });
    }
    if (postRow.is_locked && !actor.can_moderate) {
      return res.status(403).json({ error: 'Ce fil est verrouillé par la modération.' });
    }

    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (content.length < 2 || content.length > 1000) {
      return res.status(400).json({ error: 'La réponse doit contenir entre 2 et 1000 caractères.' });
    }

    const insertRes = await execSql(
      `INSERT INTO social_post_replies
       (post_id, author_type, author_id, author_name, author_role_id, content)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [postId, actor.actor_type, actor.actor_id, actor.name, actor.role_id, content]
    );

    const repRow = await queryOne('SELECT * FROM social_post_replies WHERE id = ?', [
      insertRes.insertId,
    ]);
    const repMeta = await resolveAuthorDisplay(
      repRow.author_type,
      repRow.author_id,
      repRow.author_name,
      repRow.author_role_id
    );
    const replyPayload = {
      id: repRow.id,
      post_id: repRow.post_id,
      author_type: repRow.author_type,
      author_id: repRow.author_id,
      author_name: repMeta.author_name,
      role_id: repMeta.role_id,
      role_name: repMeta.role_name,
      role_name_html: repMeta.role_name_html,
      is_founder: repMeta.is_founder,
      content: repRow.content,
      created_at: repRow.created_at,
    };

    broadcastCommunityEvent('reply:created', {
      channel_id: postRow.channel_id,
      post_id: postId,
      reply: replyPayload,
    });

    res.status(201).json({ reply: replyPayload });
  })
);

router.post(
  '/api/community/posts/:postId/vote',
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor) {
      return res.status(401).json({ error: 'Connectez-vous pour voter sur ce choix.' });
    }
    if (actor.is_suspended) {
      return res.status(403).json({ error: 'Votre compte est actuellement suspendu.' });
    }

    const postId = Number(req.params.postId);
    const optionId = Number(req.body?.option_id);
    if (!Number.isInteger(postId) || !Number.isInteger(optionId)) {
      return res.status(400).json({ error: 'Choix invalide.' });
    }

    const postRow = await queryOne(
      `SELECT p.*, COALESCE(c.is_closed, 0) AS channel_closed
       FROM social_posts p
       JOIN social_channels c ON c.id = p.channel_id
       WHERE p.id = ?`,
      [postId]
    );
    if (!postRow) {
      return res.status(404).json({ error: 'Scénario introuvable.' });
    }

    const perm = await getViewerChannelPermission(postRow.channel_id, {
      type: actor.actor_type,
      role_id: actor.role_id,
      is_founder: actor.is_founder,
    });
    if (!perm.can_view) {
      return res.status(403).json({ error: 'Vous n’avez pas accès à ce salon.' });
    }
    if (!perm.can_send) {
      return res.status(403).json({
        error: `Votre rôle « ${actor.role_name} » est en lecture seule dans ce salon.`,
      });
    }
    if (postRow.channel_closed && !actor.can_manage_channels) {
      return res.status(403).json({ error: 'Ce salon est actuellement fermé.' });
    }

    const optRow = await queryOne(
      'SELECT id FROM social_poll_options WHERE id = ? AND post_id = ?',
      [optionId, postId]
    );
    if (!optRow) {
      return res.status(400).json({ error: 'Option introuvable pour ce scénario.' });
    }

    await execSql(
      `INSERT INTO social_poll_votes (post_id, option_id, voter_type, voter_id)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         option_id = VALUES(option_id),
         created_at = UTC_TIMESTAMP()`,
      [postId, optionId, actor.actor_type, actor.actor_id]
    );

    const hydratedPost = await hydrateSocialPost(postRow, actor);
    broadcastCommunityEvent('vote:updated', {
      channel_id: postRow.channel_id,
      post_id: postId,
      poll_options: hydratedPost?.poll_options || [],
      total_votes: hydratedPost?.total_votes || 0,
    });

    res.json({ post: hydratedPost });
  })
);

router.post(
  '/api/community/posts/:postId/react',
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor) {
      return res.status(401).json({ error: 'Connectez-vous pour réagir.' });
    }
    if (actor.is_suspended) {
      return res.status(403).json({ error: 'Votre compte est actuellement suspendu.' });
    }

    const postId = Number(req.params.postId);
    const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim() : '';
    if (!Number.isInteger(postId) || !ALLOWED_REACTIONS.has(emoji)) {
      return res.status(400).json({ error: 'Réaction invalide.' });
    }

    const postRow = await queryOne(
      `SELECT p.*, COALESCE(c.is_closed, 0) AS channel_closed
       FROM social_posts p
       JOIN social_channels c ON c.id = p.channel_id
       WHERE p.id = ?`,
      [postId]
    );
    if (!postRow) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }

    const perm = await getViewerChannelPermission(postRow.channel_id, {
      type: actor.actor_type,
      role_id: actor.role_id,
      is_founder: actor.is_founder,
    });
    if (!perm.can_view) {
      return res.status(403).json({ error: 'Vous n’avez pas accès à ce salon.' });
    }
    if (!perm.can_send) {
      return res.status(403).json({
        error: `Votre rôle « ${actor.role_name} » est en lecture seule dans ce salon.`,
      });
    }
    if (postRow.channel_closed && !actor.can_manage_channels) {
      return res.status(403).json({ error: 'Ce salon est actuellement fermé.' });
    }

    const existing = await queryOne(
      'SELECT id FROM social_post_reactions WHERE post_id = ? AND emoji = ? AND actor_type = ? AND actor_id = ?',
      [postId, emoji, actor.actor_type, actor.actor_id]
    );

    if (existing) {
      await execSql('DELETE FROM social_post_reactions WHERE id = ?', [existing.id]);
    } else {
      await execSql(
        'INSERT INTO social_post_reactions (post_id, emoji, actor_type, actor_id) VALUES (?, ?, ?, ?)',
        [postId, emoji, actor.actor_type, actor.actor_id]
      );
    }

    const hydratedPost = await hydrateSocialPost(postRow, actor);
    const publicReactions = (hydratedPost?.reactions || []).map((r) => ({
      ...r,
      reacted: false,
    }));
    broadcastCommunityEvent('reaction:updated', {
      channel_id: postRow.channel_id,
      post_id: postId,
      reactions: publicReactions,
    });

    res.json({ post: hydratedPost });
  })
);

router.patch(
  '/api/community/posts/:postId/moderate',
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor || !actor.can_moderate) {
      return res.status(403).json({ error: 'Action réservée à la modération.' });
    }

    const postId = Number(req.params.postId);
    const postRow = Number.isInteger(postId)
      ? await queryOne('SELECT * FROM social_posts WHERE id = ?', [postId])
      : null;
    if (!postRow) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }

    const nextPinned =
      typeof req.body?.is_pinned === 'boolean' ? (req.body.is_pinned ? 1 : 0) : postRow.is_pinned;
    const nextLocked =
      typeof req.body?.is_locked === 'boolean' ? (req.body.is_locked ? 1 : 0) : postRow.is_locked;

    await execSql('UPDATE social_posts SET is_pinned = ?, is_locked = ? WHERE id = ?', [
      nextPinned,
      nextLocked,
      postId,
    ]);

    const updated = await queryOne('SELECT * FROM social_posts WHERE id = ?', [postId]);
    broadcastCommunityEvent('post:moderated', {
      channel_id: updated.channel_id,
      post_id: postId,
      is_pinned: Boolean(updated.is_pinned),
      is_locked: Boolean(updated.is_locked),
    });

    res.json({ post: await hydrateSocialPost(updated, actor) });
  })
);

router.delete(
  '/api/community/posts/:postId',
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const postId = Number(req.params.postId);
    const postRow = Number.isInteger(postId)
      ? await queryOne('SELECT * FROM social_posts WHERE id = ?', [postId])
      : null;
    if (!postRow) {
      return res.status(404).json({ error: 'Publication introuvable.' });
    }
    const isOwner =
      postRow.author_type === actor.actor_type && Number(postRow.author_id) === Number(actor.actor_id);
    if (!isOwner && !actor.can_moderate) {
      return res.status(403).json({ error: 'Vous ne pouvez pas supprimer ce message.' });
    }

    await execSql('DELETE FROM social_posts WHERE id = ?', [postId]);
    broadcastCommunityEvent('post:deleted', {
      channel_id: postRow.channel_id,
      post_id: postId,
    });

    res.json({ deleted: true, post_id: postId });
  })
);

router.delete(
  '/api/community/replies/:replyId',
  asyncHandler(async (req, res) => {
    const actor = await resolveAnyCommunityActor(req);
    if (!actor) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    const replyId = Number(req.params.replyId);
    const replyRow = Number.isInteger(replyId)
      ? await queryOne(
          'SELECT r.*, p.channel_id FROM social_post_replies r JOIN social_posts p ON p.id = r.post_id WHERE r.id = ?',
          [replyId]
        )
      : null;
    if (!replyRow) {
      return res.status(404).json({ error: 'Réponse introuvable.' });
    }
    const isOwner =
      replyRow.author_type === actor.actor_type && Number(replyRow.author_id) === Number(actor.actor_id);
    if (!isOwner && !actor.can_moderate) {
      return res.status(403).json({ error: 'Vous ne pouvez pas supprimer cette réponse.' });
    }

    await execSql('DELETE FROM social_post_replies WHERE id = ?', [replyId]);
    broadcastCommunityEvent('reply:deleted', {
      channel_id: replyRow.channel_id,
      post_id: replyRow.post_id,
      reply_id: replyId,
    });

    res.json({ deleted: true, reply_id: replyId });
  })
);

export default router;
