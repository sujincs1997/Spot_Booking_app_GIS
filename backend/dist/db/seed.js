import bcrypt from 'bcryptjs';
export function getTodayIstDate(offsetDays = 0) {
    const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000 + offsetDays * 86400 * 1000);
    return now.toISOString().slice(0, 10);
}
export async function seedDemoData(db) {
    const existingTemples = await db.queryOne('SELECT COUNT(*) as count FROM temples');
    if (Number(existingTemples?.count ?? 0) > 0) {
        return;
    }
    const demoTemples = [
        {
            temple_name: 'Sree Padmanabhaswamy Temple (Demo)',
            temple_name_ml: 'ശ്രീ പത്മനാഭസ്വാമി ക്ഷേത്രം (ഡെമോ)',
            address: 'West Nada, East Fort, Pazhavangadi, Thiruvananthapuram, Kerala 695023',
            district: 'Thiruvananthapuram',
            image_url: 'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?auto=format&fit=crop&w=1200&q=80',
            description: 'Historic Kerala-Dravidian Mahakshetram located in the heart of Thiruvananthapuram. Demo geofence configured at 300m around the East/West Nada perimeter.',
            latitude: 8.4829,
            longitude: 76.9436,
            geofence_radius: 300,
            daily_capacity: 600,
            opening_time: '04:30',
            closing_time: '20:30',
            avg_service_minutes: 2,
        },
        {
            temple_name: 'Guruvayur Sree Krishna Temple (Demo)',
            temple_name_ml: 'ഗുരുവായൂർ ശ്രീകൃഷ്ണ ക്ഷേത്രം (ഡെമോ)',
            address: 'East Nada, Guruvayur, Thrissur District, Kerala 680101',
            district: 'Thrissur',
            image_url: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=1200&q=80',
            description: 'Renowned Bhooloka Vaikuntha shrine in Guruvayur. Spot darshan tokens are issued strictly within the 250m temple nada geofence.',
            latitude: 10.5944,
            longitude: 76.0394,
            geofence_radius: 250,
            daily_capacity: 800,
            opening_time: '03:30',
            closing_time: '21:15',
            avg_service_minutes: 2,
        },
        {
            temple_name: 'Vadakkunnathan Temple (Demo)',
            temple_name_ml: 'വടക്കുംനാഥൻ ക്ഷേത്രം (ഡെമോ)',
            address: 'Thekkinkadu Maidan, Swaraj Round, Thrissur, Kerala 680001',
            district: 'Thrissur',
            image_url: 'https://images.unsplash.com/photo-1609947017136-9daf32a5eb16?auto=format&fit=crop&w=1200&q=80',
            description: 'UNESCO-recognized classic Kerala architectural heritage temple at Thekkinkadu Maidan with a 350m spot queue perimeter.',
            latitude: 10.5244,
            longitude: 76.2145,
            geofence_radius: 350,
            daily_capacity: 450,
            opening_time: '04:00',
            closing_time: '20:00',
            avg_service_minutes: 3,
        },
        {
            temple_name: 'Attukal Bhagavathy Temple (Demo)',
            temple_name_ml: 'ആറ്റുകാൽ ഭഗവതി ക്ഷേത്രം (ഡെമോ)',
            address: 'Attukal Temple Rd, Manacaud, Thiruvananthapuram, Kerala 695009',
            district: 'Thiruvananthapuram',
            image_url: 'https://images.unsplash.com/photo-1561361513-2d000a50f0dc?auto=format&fit=crop&w=1200&q=80',
            description: 'Sacred Devi temple in Thiruvananthapuram configured with a 200m spot booking geofence and dedicated special darshan slots.',
            latitude: 8.4694,
            longitude: 76.9539,
            geofence_radius: 200,
            daily_capacity: 400,
            opening_time: '04:30',
            closing_time: '20:30',
            avg_service_minutes: 3,
        },
    ];
    const templeIds = [];
    for (const t of demoTemples) {
        const res = await db.execute(`INSERT INTO temples (
        temple_name, temple_name_ml, address, district, image_url, description,
        latitude, longitude, geofence_radius, daily_capacity,
        opening_time, closing_time, booking_enabled, allow_multiple_bookings,
        avg_service_minutes, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            t.temple_name,
            t.temple_name_ml,
            t.address,
            t.district,
            t.image_url,
            t.description,
            t.latitude,
            t.longitude,
            t.geofence_radius,
            t.daily_capacity,
            t.opening_time,
            t.closing_time,
            1,
            0,
            t.avg_service_minutes,
            1,
        ]);
        const templeId = res.lastInsertRowid;
        templeIds.push(templeId);
        await db.execute(`INSERT INTO queue_status (temple_id, current_token, currently_serving, estimated_wait_time)
       VALUES (?, ?, ?, ?)`, [templeId, 0, 'Not Started', 0]);
    }
    const slotTemplates = [
        { start: '06:00', end: '08:00', category: 'General Darshan', capacity: 120 },
        { start: '08:00', end: '10:00', category: 'General Darshan', capacity: 150 },
        { start: '10:00', end: '12:00', category: 'Special Darshan', capacity: 80 },
        { start: '16:30', end: '18:30', category: 'General Darshan', capacity: 140 },
        { start: '18:30', end: '20:30', category: 'Senior Citizen / Divyang', capacity: 60 },
    ];
    const dates = [getTodayIstDate(0), getTodayIstDate(1)];
    for (const templeId of templeIds) {
        for (const slotDate of dates) {
            for (const tpl of slotTemplates) {
                await db.execute(`INSERT INTO queue_slots (temple_id, slot_date, start_time, end_time, category, capacity, booked_count, status)
           VALUES (?, ?, ?, ?, ?, ?, 0, 'open')`, [templeId, slotDate, tpl.start, tpl.end, tpl.category, tpl.capacity]);
            }
        }
    }
    // Demo Users (Password for Admin/Operator in demo: Demo@1234)
    const demoPasswordHash = await bcrypt.hash('Demo@1234', 10);
    const demoUsers = [
        {
            full_name: 'Arjun Nair (Demo Devotee)',
            mobile_number: '+919876543210',
            role: 'devotee',
            assigned_temple_id: null,
        },
        {
            full_name: 'Meera Menon (Demo Admin)',
            mobile_number: '+919876500001',
            role: 'admin',
            assigned_temple_id: null,
        },
        {
            full_name: 'Suresh Kumar (Demo Gate Operator)',
            mobile_number: '+919876500002',
            role: 'operator',
            assigned_temple_id: templeIds[0] ?? 1,
        },
    ];
    for (const u of demoUsers) {
        await db.execute(`INSERT INTO users (full_name, mobile_number, password_hash, role, assigned_temple_id, preferred_language, is_demo)
       VALUES (?, ?, ?, ?, ?, 'en', 1)`, [u.full_name, u.mobile_number, demoPasswordHash, u.role, u.assigned_temple_id]);
    }
}
//# sourceMappingURL=seed.js.map