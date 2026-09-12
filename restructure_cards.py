#!/usr/bin/env python3
"""
Restructure action cards:
1. Move metadata (actionType, location, date) above title
2. Make CTA button full width
3. Keep skills display
"""

def restructure_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Update CSS - replace action-card styles
    old_css = """        .action-card {
            background: white;
            border-radius: var(--radius);
            box-shadow: var(--shadow);
            padding: 1.2rem;
            border-left: 4px solid var(--gold);
            width: 100%;
            }
        .action-card h3 { color: var(--dark); margin-bottom: 0.3rem; }
        .action-card .action-desc { color: var(--gray); font-size: 0.9rem; margin-bottom: 0.8rem; }"""
    
    new_css = """        .action-card {
            background: white;
            border-radius: 20px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.06);
            padding: 1.8rem;
            display: flex;
            flex-direction: column;
            gap: 1rem;
            transition: all 0.2s ease;
            width: 100%;
        }
        .action-card:hover {
            box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            transform: translateY(-2px);
        }
        .action-card .action-metadata {
            display: flex;
            flex-wrap: wrap;
            gap: 0.8rem;
            font-size: 0.85rem;
            color: var(--gray);
            margin-bottom: 0.5rem;
        }
        .action-card .action-metadata > span {
            display: flex;
            align-items: center;
            gap: 0.3rem;
        }
        .action-card h3 {
            color: var(--dark);
            font-size: 1.3rem;
            margin: 0 0 0.5rem 0;
            line-height: 1.3;
        }
        .action-card .action-desc {
            color: var(--gray);
            font-size: 0.95rem;
            line-height: 1.5;
            margin: 0 0 0.8rem 0;
        }
        .action-card .btn-primary {
            width: 100%;
            padding: 0.8rem 1.2rem;
            font-size: 1rem;
            border-radius: 12px;
        }"""
    
    content = content.replace(old_css, new_css)
    
    # Update dark mode CSS
    old_dark = """        body.dark-theme .action-card { background: #16213e; border-left-color: var(--gold); }
        body.dark-theme .action-card h3 { color: var(--dark); }
        body.dark-theme .action-card .action-desc { color: var(--gray); }
        body.dark-theme .action-card .action-stats { color: var(--gray); }"""
    
    new_dark = """        body.dark-theme .action-card {
            background: #16213e;
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        }
        body.dark-theme .action-card:hover {
            box-shadow: 0 4px 12px rgba(0,0,0,0.4);
        }
        body.dark-theme .action-card h3 {
            color: var(--dark);
        }
        body.dark-theme .action-card .action-desc {
            color: var(--gray);
        }
        body.dark-theme .action-card .action-metadata {
            color: #a0aec0;
        }"""
    
    content = content.replace(old_dark, new_dark)
    
    # Restructure HTML template
    old_template = """                                <div class="action-card">
                                    <h3>${escapeHtml((a.translations && a.translations[_lang] && a.translations[_lang].title) || a.title || '')}</h3>
                                    <p class="action-desc">${escapeHtml((a.translations && a.translations[_lang] && a.translations[_lang].contains) || a.contains || '')}</p>
                                    <div class="action-stats" style="display:flex;flex-wrap:wrap;gap:0.5rem;margin:0.8rem 0;">
                                        <span class="action-stat-badge" style="cursor:pointer;text-decoration:underline;text-decoration-color:var(--gold)" onclick="showActionSigners('${a.id}')" title="Voir les participants">
                                            <span class="stat-icon">👥</span>
                                            <span>${t('action.participants', {signed, needed})}</span>
                                        </span>${(() => {"""
    
    new_template = """                                <div class="action-card">
                                    <div class="action-metadata">
                                        <span>
                                            <span style="font-size:1rem">🔄</span>
                                            <span>${t('action.' + (a.actionType || 'one-time'))}</span>
                                        </span>
                                        <span>
                                            <span style="font-size:1rem">${a.actionLocation === 'public' ? '📍' : a.actionLocation === 'home' ? '🏠' : '🌐'}</span>
                                            <span>${a.actionLocation === 'public' ? escapeHtml(a.actionAddress || t('action.public-location')) : a.actionLocation === 'home' ? t('metro.loc-home') : t('metro.loc-online')}</span>
                                        </span>
                                        <span>
                                            <span style="font-size:1rem">📅</span>
                                            <span>${a.start || a.end || t('action.flexible')}</span>
                                        </span>
                                    </div>
                                    <h3>${escapeHtml((a.translations && a.translations[_lang] && a.translations[_lang].title) || a.title || '')}</h3>
                                    <p class="action-desc">${escapeHtml((a.translations && a.translations[_lang] && a.translations[_lang].contains) || a.contains || '')}</p>
                                    <div class="action-stats" style="display:flex;flex-wrap:wrap;gap:0.5rem;margin:0.8rem 0;">
                                        <span class="action-stat-badge" style="cursor:pointer;text-decoration:underline;text-decoration-color:var(--gold)" onclick="showActionSigners('${a.id}')" title="Voir les participants">
                                            <span class="stat-icon">👥</span>
                                            <span>${t('action.participants', {signed, needed})}</span>
                                        </span>${(() => {"""
    
    content = content.replace(old_template, new_template)
    
    # Remove duplicate metadata from action-stats (date, actionType, location)
    # These are now in action-metadata above
    old_stats = """                                        })()}
                                        <span class="action-stat-badge">
                                            <span class="stat-icon">📅</span>
                                            <span>${a.start || a.end || 'Flexible'}</span>
                                        </span>
                                        <span class="action-stat-badge">
                                            <span class="stat-icon">🔄</span>
                                            <span>${t('action.' + (a.actionType || 'one-time'))}</span>
                                        </span>
                                        <span class="action-stat-badge">
                                            <span class="stat-icon">${a.actionLocation === 'public' ? '📍' : a.actionLocation === 'home' ? '🏠' : '🌐'}</span>
                                            <span>${a.actionLocation === 'public' ? escapeHtml(a.actionAddress || '') : a.actionLocation === 'home' ? t('metro.loc-home') : t('metro.loc-online')}</span>
                                        </span>${a.isPaid ? '<span class="action-stat-badge paid" title="' + escapeHtml(a.payDescription || '') + '"><span class="stat-icon">💰</span><span>' + escapeHtml(a.payDescription || t('action.paid') || 'Rémunéré') + '</span></span>' : ''}${a.engagementUnit ? '<span class="action-stat-badge" style="background:#e3f2fd;color:#1565c0;border-color:#bbdefb"><span class="stat-icon">📦</span><span>Par ' + escapeHtml(a.engagementUnit) + (a.maxPerPerson ? ' (max ' + a.maxPerPerson + ')' : '') + '</span></span>' : ''}"""
    
    new_stats = """                                        })()}${a.isPaid ? '<span class="action-stat-badge paid" title="' + escapeHtml(a.payDescription || '') + '"><span class="stat-icon">💰</span><span>' + escapeHtml(a.payDescription || t('action.paid') || 'Rémunéré') + '</span></span>' : ''}${a.engagementUnit ? '<span class="action-stat-badge" style="background:#e3f2fd;color:#1565c0;border-color:#bbdefb"><span class="stat-icon">📦</span><span>Par ' + escapeHtml(a.engagementUnit) + (a.maxPerPerson ? ' (max ' + a.maxPerPerson + ')' : '') + '</span></span>' : ''}"""
    
    content = content.replace(old_stats, new_stats)
    
    # Make CTA button full width
    old_cta = """                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap">
                                        <div>${(() => {"""
    
    new_cta = """                                    <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-top:0.5rem">
                                        <div style="flex:1">${(() => {"""
    
    content = content.replace(old_cta, new_cta)
    
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
    
    print(f"✓ Updated {filepath}")

# Update both staging and prod
restructure_file('staging/index.html')
restructure_file('prod/index.html')

print("✓ All files updated")
