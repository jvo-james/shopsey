import { db, FieldValue, requireAdmin } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';
import { isUnchangedDemoProduct } from '../lib/demo-catalogue.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    const admin = await requireAdmin(event);
    if (!db) return json(503, { error: 'The product catalogue is temporarily unavailable.' });

    const migrationRef = db.collection('settings').doc('demoCatalogueCleanupV1');
    const migrationSnap = await migrationRef.get();
    if (migrationSnap.exists && migrationSnap.data()?.complete === true) {
      return json(200, { success: true, alreadyComplete: true, removedCount: Number(migrationSnap.data()?.removedCount || 0) });
    }

    const snapshot = await db.collection('products').get();
    const demoDocs = snapshot.docs.filter(doc => isUnchangedDemoProduct(doc.id, doc.data()));
    const removedIds = demoDocs.map(doc => doc.id);
    for (let offset = 0; offset < demoDocs.length; offset += 450) {
      const batch = db.batch();
      demoDocs.slice(offset, offset + 450).forEach(doc => batch.delete(doc.ref));
      await batch.commit();
    }

    await migrationRef.set({
      complete: true,
      removedCount: removedIds.length,
      removedProductIds: removedIds,
      completedAt: FieldValue.serverTimestamp(),
      completedBy: admin.uid
    }, { merge: true });

    return json(200, { success: true, removedCount: removedIds.length, removedProductIds: removedIds });
  } catch (error) {
    return fail(error, error.statusCode || 500);
  }
}
