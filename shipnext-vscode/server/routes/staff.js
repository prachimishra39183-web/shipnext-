
const express = require('express');
const prisma = require('../prisma');
const {
  authenticateToken,
  authorizeRole
} = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken, authorizeRole('ADMIN'));

const permissionsAllowed = [
  'DASHBOARD',
  'CUSTOMERS',
  'SHIPMENTS',
  'BOOKINGS',
  'WALLET',
  'ENQUIRIES',
  'SUPPORT',
  'NDR',
  'REPORTS',
  'RATE_MASTER',
  'STAFF_MANAGEMENT'
];

async function getStaffProfile(userId) {
  return prisma.staffProfile.findUnique({
    where: { userId }
  });
}

async function getOrCreateStaffProfile(userId) {
  return prisma.staffProfile.upsert({
    where: { userId },
    create: {
      userId,
      designation: 'Administrator',
      department: 'Administration'
    },
    update: {}
  });
}

function validDate(value) {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) ? date : null;
}

// ==========================================
// 1. STAFF DIRECTORY
// ==========================================

router.get('/', async (req, res) => {
  try {
    const staff = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        staffProfile: true
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, staff });
  } catch (error) {
    console.error('Staff directory error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to load staff directory.'
    });
  }
});

// ==========================================
// 2. CREATE / UPDATE STAFF PROFILE
// ==========================================

router.put('/:userId/profile', async (req, res) => {
  try {
    const { userId } = req.params;

    const {
      name,
      email,
      phone,
      employeeCode,
      designation,
      department,
      employmentType,
      joiningDate,
      permissions,
      notes
    } = req.body;

    const user = await prisma.user.findFirst({
      where: { id: userId, role: 'ADMIN' }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Admin account not found.'
      });
    }

    if (!designation || !designation.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Designation is required.'
      });
    }

    if (
      permissions !== undefined &&
      (!Array.isArray(permissions) ||
        !permissions.every(p => permissionsAllowed.includes(p)))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid permissions selected.'
      });
    }

    // An admin cannot change their own permissions.
    if (
      userId === req.user.userId &&
      permissions !== undefined
    ) {
      return res.status(403).json({
        success: false,
        message: 'You cannot change your own permissions.'
      });
    }

    const parsedJoiningDate = joiningDate
      ? validDate(joiningDate)
      : null;

    if (joiningDate && !parsedJoiningDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid joining date.'
      });
    }

    const result = await prisma.$transaction(async tx => {
      const userData = {};

      if (name !== undefined) userData.name = name.trim();
      if (email !== undefined) {
        userData.email = email.trim().toLowerCase();
      }
      if (phone !== undefined) {
        userData.phone = phone.trim() || null;
      }

      if (Object.keys(userData).length) {
        await tx.user.update({
          where: { id: userId },
          data: userData
        });
      }

      return tx.staffProfile.upsert({
        where: { userId },
        create: {
          userId,
          employeeCode: employeeCode || null,
          designation: designation.trim(),
          department: department || null,
          employmentType: employmentType || null,
          joiningDate: parsedJoiningDate,
          permissions: permissions || [],
          notes: notes || null
        },
        update: {
          employeeCode: employeeCode || null,
          designation: designation.trim(),
          department: department || null,
          employmentType: employmentType || null,
          joiningDate: parsedJoiningDate,
          ...(permissions !== undefined && { permissions }),
          notes: notes || null
        }
      });
    });

    res.json({
      success: true,
      message: 'Staff profile saved successfully.',
      profile: result
    });
  } catch (error) {
    console.error('Staff profile update error:', error);

    res.status(error.code === 'P2002' ? 409 : 500).json({
      success: false,
      message: error.code === 'P2002'
        ? 'Email or employee code is already in use.'
        : 'Unable to save staff profile.'
    });
  }
});

// ==========================================
// 3. ASSIGN / UPDATE ROLE
// ==========================================

router.put('/:userId/role', async (req, res) => {
  try {
    const { userId } = req.params;
    const { designation, department, permissions } = req.body;

    if (userId === req.user.userId) {
      return res.status(403).json({
        success: false,
        message: 'You cannot change your own role or permissions.'
      });
    }

    if (!designation || !designation.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Designation is required.'
      });
    }

    if (
      permissions !== undefined &&
      (!Array.isArray(permissions) ||
        !permissions.every(p => permissionsAllowed.includes(p)))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid permissions.'
      });
    }

    const user = await prisma.user.findFirst({
      where: { id: userId, role: 'ADMIN' }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found.'
      });
    }

    const profile = await prisma.staffProfile.upsert({
      where: { userId },
      create: {
        userId,
        designation: designation.trim(),
        department: department || null,
        permissions: permissions || []
      },
      update: {
        designation: designation.trim(),
        department: department || null,
        ...(permissions !== undefined && { permissions })
      }
    });

    res.json({
      success: true,
      message: 'Staff role assigned successfully.',
      profile
    });
  } catch (error) {
    console.error('Role assignment error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to assign role.'
    });
  }
});

// ==========================================
// 4. STAFF ATTENDANCE
// ==========================================

// Record or update attendance
router.post('/attendance', async (req, res) => {
  try {
    const { staffId, date, checkIn, checkOut, status, notes } = req.body;

    const profile = await prisma.staffProfile.findUnique({
      where: { id: staffId }
    });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Staff profile not found.'
      });
    }

    const parsedDate = validDate(date);

    if (!parsedDate) {
      return res.status(400).json({
        success: false,
        message: 'A valid attendance date is required.'
      });
    }

    const allowedStatuses = [
      'PRESENT', 'HALF_DAY', 'ABSENT', 'LEAVE', 'HOLIDAY'
    ];

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid attendance status.'
      });
    }

    const parsedCheckIn = checkIn ? validDate(checkIn) : null;
    const parsedCheckOut = checkOut ? validDate(checkOut) : null;

    if (
      (checkIn && !parsedCheckIn) ||
      (checkOut && !parsedCheckOut)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid check-in or check-out time.'
      });
    }

    if (
      parsedCheckIn &&
      parsedCheckOut &&
      parsedCheckOut < parsedCheckIn
    ) {
      return res.status(400).json({
        success: false,
        message: 'Check-out cannot be before check-in.'
      });
    }

    const day = new Date(Date.UTC(
      parsedDate.getUTCFullYear(),
      parsedDate.getUTCMonth(),
      parsedDate.getUTCDate()
    ));

    const attendance = await prisma.staffAttendance.upsert({
      where: {
        staffId_date: {
          staffId,
          date: day
        }
      },
      create: {
        staffId,
        date: day,
        checkIn: parsedCheckIn,
        checkOut: parsedCheckOut,
        status: status || 'PRESENT',
        notes: notes || null
      },
      update: {
        ...(checkIn !== undefined && { checkIn: parsedCheckIn }),
        ...(checkOut !== undefined && { checkOut: parsedCheckOut }),
        ...(status && { status }),
        ...(notes !== undefined && { notes })
      }
    });

    res.json({
      success: true,
      message: 'Attendance saved.',
      attendance
    });
  } catch (error) {
    console.error('Attendance error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to save attendance.'
    });
  }
});

// Get attendance records
router.get('/attendance', async (req, res) => {
  try {
    const { staffId, from, to } = req.query;

    const where = {};

    if (staffId) where.staffId = staffId;

    if (from || to) {
      where.date = {};
      if (from) where.date.gte = validDate(from);
      if (to) where.date.lte = validDate(to);

      if (!Object.values(where.date).every(Boolean)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date filter.'
        });
      }
    }

    const attendance = await prisma.staffAttendance.findMany({
      where,
      include: {
        staff: {
          include: {
            user: {
              select: { id: true, name: true, email: true }
            }
          }
        }
      },
      orderBy: { date: 'desc' }
    });

    res.json({ success: true, attendance });
  } catch (error) {
    console.error('Attendance fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to fetch attendance.'
    });
  }
});

// ==========================================
// 5. TASK MANAGEMENT
// ==========================================

// Create task
router.post('/tasks', async (req, res) => {
  try {
    const { title, description, assignedToId, priority, dueDate } = req.body;

    if (!title || !title.trim() || !assignedToId) {
      return res.status(400).json({
        success: false,
        message: 'Task title and assigned staff are required.'
      });
    }

    const [assignee, creator] = await Promise.all([
      prisma.staffProfile.findUnique({ where: { id: assignedToId } }),
      getOrCreateStaffProfile(req.user.userId)
    ]);

    if (!assignee) {
      return res.status(404).json({
        success: false,
        message: 'Assigned staff profile not found.'
      });
    }

    const allowedPriorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

    if (priority && !allowedPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid task priority.'
      });
    }

    const parsedDueDate = dueDate ? validDate(dueDate) : null;

    if (dueDate && !parsedDueDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid due date.'
      });
    }

    const task = await prisma.staffTask.create({
      data: {
        title: title.trim(),
        description: description || null,
        assignedToId,
        createdById: creator.id,
        priority: priority || 'MEDIUM',
        dueDate: parsedDueDate
      },
      include: {
        assignedTo: {
          include: {
            user: { select: { name: true, email: true } }
          }
        },
        createdBy: {
          include: {
            user: { select: { name: true } }
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Task assigned successfully.',
      task
    });
  } catch (error) {
    console.error('Task creation error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to assign task.'
    });
  }
});

// List tasks
router.get('/tasks', async (req, res) => {
  try {
    const { staffId, status } = req.query;
    const where = {};

    if (staffId) where.assignedToId = staffId;
    if (status) where.status = status;

    const tasks = await prisma.staffTask.findMany({
      where,
      include: {
        assignedTo: {
          include: {
            user: { select: { name: true, email: true } }
          }
        },
        createdBy: {
          include: {
            user: { select: { name: true, email: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, tasks });
  } catch (error) {
    console.error('Task list error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to fetch tasks.'
    });
  }
});

// Update task status
router.patch('/tasks/:taskId', async (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = [
      'PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid task status.'
      });
    }

    const task = await prisma.staffTask.update({
      where: { id: req.params.taskId },
      data: {
        status,
        completedAt: status === 'COMPLETED' ? new Date() : null
      }
    });

    res.json({
      success: true,
      message: 'Task updated.',
      task
    });
  } catch (error) {
    console.error('Task update error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to update task.'
    });
  }
});

// ==========================================
// 6. STAFF ACTIVITY LOGS
// ==========================================

// Record action for the currently logged-in admin
router.post('/activities', async (req, res) => {
  try {
    const {
      action,
      module,
      description,
      entityType,
      entityId,
      metadata
    } = req.body;

    if (!action || !module) {
      return res.status(400).json({
        success: false,
        message: 'Action and module are required.'
      });
    }

    const profile = await getOrCreateStaffProfile(req.user.userId);

    const activity = await prisma.staffActivityLog.create({
      data: {
        staffId: profile.id,
        action,
        module,
        description: description || null,
        entityType: entityType || null,
        entityId: entityId || null,
        metadata: metadata || undefined,
        ipAddress: req.ip
      }
    });

    res.status(201).json({
      success: true,
      activity
    });
  } catch (error) {
    console.error('Activity logging error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to record activity.'
    });
  }
});

// Fetch activity history
router.get('/activities', async (req, res) => {
  try {
    const { staffId, module, from, to } = req.query;
    const where = {};

    if (staffId) where.staffId = staffId;
    if (module) where.module = module;

    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = validDate(from);
      if (to) where.createdAt.lte = validDate(to);

      if (!Object.values(where.createdAt).every(Boolean)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date filter.'
        });
      }
    }

    const activities = await prisma.staffActivityLog.findMany({
      where,
      include: {
        staff: {
          include: {
            user: { select: { name: true, email: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 1000
    });

    res.json({ success: true, activities });
  } catch (error) {
    console.error('Activity fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to fetch activity logs.'
    });
  }
});

// ==========================================
// 7. STAFF REPORT DATA
// ==========================================

router.get('/reports', async (req, res) => {
  try {
    const { from, to, staffId } = req.query;

    const dateFilter = {};

    if (from) {
      dateFilter.gte = validDate(from);
    }

    if (to) {
      dateFilter.lte = validDate(to);
    }

    if (
      (from && !dateFilter.gte) ||
      (to && !dateFilter.lte)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid report date range.'
      });
    }

    const profileWhere = staffId ? { id: staffId } : {};

    const [profiles, tasks, attendance, activities] = await Promise.all([
      prisma.staffProfile.findMany({
        where: profileWhere,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              isActive: true
            }
          }
        }
      }),

      prisma.staffTask.findMany({
        where: {
          ...(staffId && { assignedToId: staffId }),
          ...(Object.keys(dateFilter).length && { createdAt: dateFilter })
        }
      }),

      prisma.staffAttendance.findMany({
        where: {
          ...(staffId && { staffId }),
          ...(Object.keys(dateFilter).length && { date: dateFilter })
        }
      }),

      prisma.staffActivityLog.findMany({
        where: {
          ...(staffId && { staffId }),
          ...(Object.keys(dateFilter).length && { createdAt: dateFilter })
        }
      })
    ]);

    const staffSummary = profiles.map(profile => {
      const staffTasks = tasks.filter(
        task => task.assignedToId === profile.id
      );

      const staffAttendance = attendance.filter(
        item => item.staffId === profile.id
      );

      const staffActivities = activities.filter(
        item => item.staffId === profile.id
      );

      return {
        staffId: profile.id,
        name: profile.user.name,
        email: profile.user.email,
        designation: profile.designation,
        department: profile.department,
        isActive: profile.user.isActive,
        totalTasks: staffTasks.length,
        completedTasks: staffTasks.filter(
          task => task.status === 'COMPLETED'
        ).length,
        pendingTasks: staffTasks.filter(
          task => task.status === 'PENDING'
        ).length,
        inProgressTasks: staffTasks.filter(
          task => task.status === 'IN_PROGRESS'
        ).length,
        attendanceRecords: staffAttendance.length,
        presentDays: staffAttendance.filter(
          item => item.status === 'PRESENT'
        ).length,
        halfDays: staffAttendance.filter(
          item => item.status === 'HALF_DAY'
        ).length,
        absentDays: staffAttendance.filter(
          item => item.status === 'ABSENT'
        ).length,
        leaveDays: staffAttendance.filter(
          item => item.status === 'LEAVE'
        ).length,
        activityCount: staffActivities.length
      };
    });

    res.json({
      success: true,
      summary: {
        totalStaff: profiles.length,
        totalTasks: tasks.length,
        completedTasks: tasks.filter(
          task => task.status === 'COMPLETED'
        ).length,
        pendingTasks: tasks.filter(
          task => task.status === 'PENDING'
        ).length,
        attendanceRecords: attendance.length,
        activityCount: activities.length
      },
      staff: staffSummary,
      tasks,
      attendance,
      activities
    });
  } catch (error) {
    console.error('Staff report error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to generate staff reports.'
    });
  }
});

module.exports = router;
