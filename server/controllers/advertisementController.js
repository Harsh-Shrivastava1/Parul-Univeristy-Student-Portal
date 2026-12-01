const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const Advertisement = require('../models/Advertisement');
const { toInternship } = require('../utils/mappers');

// Only advertisements visible to students (published, not deleted/archived).
const visibleFilter = {
  isDeleted: { $ne: true },
  status: { $in: ['Published', 'Open'] },
};

// The page is public, so a visitor without a student login does not get the
// Internship Cell staff contact (name and email): a public page would hand
// those to scrapers. Signed-in students see them as before.
const isStudent = (req) => !!(req.user && req.user.role === 'student');
function forViewer(req, internship) {
  if (!internship || isStudent(req)) return internship;
  const { contactPerson, contactEmail, ...rest } = internship;
  return rest;
}

// GET /api/advertisements  (TEC-owned, read-only, public)
const list = asyncHandler(async (req, res) => {
  const docs = await Advertisement.find(visibleFilter).lean();
  let data = docs.map(toInternship).filter(Boolean).map((i) => forViewer(req, i));

  const q = (req.query.q || '').toString().trim().toLowerCase();
  if (q) {
    data = data.filter(
      (i) =>
        i.postName.toLowerCase().includes(q) ||
        i.department.toLowerCase().includes(q) ||
        (i.skills || []).some((s) => String(s).toLowerCase().includes(q))
    );
  }

  data.sort((a, b) => new Date(b.postedDate).getTime() - new Date(a.postedDate).getTime());
  res.json({ success: true, data });
});

// GET /api/advertisements/:id  (TEC-owned, read-only, public)
const getOne = asyncHandler(async (req, res) => {
  // Apply the SAME visibility filter the list route uses. Checking only
  // isDeleted let any student read a Draft, Closed or Archived advertisement by
  // id — including its contact person and contact email — and advertisement ids
  // are visible to them in their own application records.
  const ad = await Advertisement.findOne({
    id: String(req.params.id || ''),
    ...visibleFilter,
  }).lean();
  if (!ad) throw new ApiError(404, 'Internship not found.');
  res.json({ success: true, data: forViewer(req, toInternship(ad)) });
});

module.exports = { list, getOne };
