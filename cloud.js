/* Cloud adapter for the shared family workspace. */
(() => {
  const config = window.MORAJATNA_CLOUD || {};
  const configured = Boolean(config.url && config.publishableKey);
  const client = configured && window.supabase?.createClient
    ? window.supabase.createClient(config.url, config.publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
    : null;
  let familyId = null;
  let channel = null;
  const Cloud = {
    configured,
    client,
    async session() { return client ? client.auth.getSession() : { data: { session: null }, error: null }; },
    onAuthChange(fn) { return client?.auth.onAuthStateChange(fn); },
    async signIn(email, password) { return client.auth.signInWithPassword({ email, password }); },
    async signUp(email, password) { return client.auth.signUp({ email, password }); },
    async signOut() { return client.auth.signOut(); },
    async getMembership(userId) {
      const { data, error } = await client.from('family_members').select('family_id,display_name,families(id,name,invite_code)').eq('user_id', userId).limit(1).maybeSingle();
      if (error) throw error;
      familyId = data?.family_id || null;
      return data;
    },
    async createFamily(name, displayName) {
      const { data, error } = await client.rpc('create_family', { p_family_name: name, p_display_name: displayName });
      if (error) throw error;
      return data?.[0];
    },
    async joinFamily(code, displayName) {
      const { data, error } = await client.rpc('join_family', { p_invite_code: code, p_display_name: displayName });
      if (error) throw error;
      return data?.[0];
    },
    async loadFamily(userId) {
      const membership = await this.getMembership(userId);
      if (!membership) return { membership: null, members: [], progress: [], preferences: null };
      const id = membership.family_id;
      const [membersResult, progressResult, eventsResult, settingsResult] = await Promise.all([
        client.from('family_members').select('user_id,display_name,joined_at').eq('family_id', id).order('joined_at'),
        client.from('review_progress').select('user_id,mode,item_number,completed,completed_at').eq('family_id', id),
        client.from('review_events').select('user_id,mode,item_number,reviewed_on').eq('family_id', id),
        client.from('member_settings').select('mode,daily_target,target_unit,plan_style,juz_start,plan_kind,selected_items,reminder_enabled,reminder_time').eq('user_id', userId).maybeSingle()
      ]);
      if (membersResult.error) throw membersResult.error;
      if (progressResult.error) throw progressResult.error;
      if (eventsResult.error) throw eventsResult.error;
      if (settingsResult.error) throw settingsResult.error;
      return { membership, members: membersResult.data || [], progress: progressResult.data || [], events: eventsResult.data || [], preferences: settingsResult.data };
    },
    async setProgress(userId, mode, itemNumber, completed) {
      if (!familyId) throw new Error('الحساب غير مرتبط بأسرة بعد');
      const query = client.from('review_progress');
      const result = completed
        ? await query.upsert({ family_id: familyId, user_id: userId, mode, item_number: itemNumber, completed: true, completed_at: new Date().toISOString() }, { onConflict: 'family_id,user_id,mode,item_number' })
        : await query.delete().eq('family_id', familyId).eq('user_id', userId).eq('mode', mode).eq('item_number', itemNumber);
      if (result.error) throw result.error;
      const history = client.from('review_events');
      const eventResult = completed
        ? await history.upsert({ family_id: familyId, user_id: userId, mode, item_number: itemNumber, reviewed_on: new Date().toISOString().slice(0,10) }, { onConflict: 'family_id,user_id,mode,item_number,reviewed_on' })
        : await history.delete().eq('family_id', familyId).eq('user_id', userId).eq('mode', mode).eq('item_number', itemNumber);
      if (eventResult.error) throw eventResult.error;
    },
    async removeTodayEvent(userId, mode, itemNumber) {
      if (!familyId) return;
      const { error } = await client.from('review_events').delete().eq('family_id', familyId).eq('user_id', userId).eq('mode', mode).eq('item_number', itemNumber).eq('reviewed_on', new Date().toISOString().slice(0,10));
      if (error) throw error;
    },
    async savePreferences(userId, values) {
      if (!familyId) throw new Error('الحساب غير مرتبط بأسرة بعد');
      const { error } = await client.from('member_settings').upsert({ user_id: userId, family_id: familyId, mode: values.mode, daily_target: values.target, target_unit: values.targetUnit, plan_style: values.planStyle, juz_start: values.juzStart, plan_kind: values.planKind, selected_items: values.selected || [], reminder_enabled: values.reminder, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    subscribe(family, onChange) {
      if (channel) client.removeChannel(channel);
      familyId = family;
      channel = client.channel('family-progress-' + family)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'review_progress', filter: 'family_id=eq.' + family }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'review_events', filter: 'family_id=eq.' + family }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'family_members', filter: 'family_id=eq.' + family }, onChange)
        .subscribe();
      return channel;
    }
  };
  window.MorajaatnaCloud = Cloud;
})();
