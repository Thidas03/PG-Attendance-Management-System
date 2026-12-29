require('dotenv').config();
const mongoose = require('mongoose');
const Employee = require('../models/Employee');

const EMPLOYEES = [
  { employeeId: 'PG-001', fullName: 'RAMANI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-002', fullName: 'SUNILAKANTHI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-003', fullName: 'CHAROSA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-004', fullName: 'MADHUBASHINI', designation: 'Supervisor', department: 'Supervision' },
  { employeeId: 'PG-005', fullName: 'HASITHA', designation: 'Other', department: 'General' },
  { employeeId: 'PG-006', fullName: 'SHIRAJ', designation: 'Printing Section', department: 'Printing' },
  { employeeId: 'PG-007', fullName: 'AJANTHA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-008', fullName: 'WASANTHA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-009', fullName: 'CHANDIMA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-010', fullName: 'RENUKA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-011', fullName: 'SEELAWATHI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-012', fullName: 'MENUKA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-013', fullName: 'DHAMMI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-014', fullName: 'PABA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-015', fullName: 'NISHANTHI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-016', fullName: 'NIMMI', designation: 'Other', department: 'General' },
  { employeeId: 'PG-017', fullName: 'SHYAMALI DIAS', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-018', fullName: 'DAMAYANTHI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-019', fullName: 'KOSALA', designation: 'Printing Section', department: 'Printing' },
  { employeeId: 'PG-020', fullName: 'HASHAN', designation: 'Printing Section', department: 'Printing' },
  { employeeId: 'PG-021', fullName: 'CHAMILA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-022', fullName: 'SHASHINTHA', designation: 'Printing Section', department: 'Printing' },
  { employeeId: 'PG-023', fullName: 'CHANDRIKA', designation: 'Helper', department: 'Sewing' },
  { employeeId: 'PG-024', fullName: 'SUNEETHA', designation: 'Helper', department: 'Sewing' },
  { employeeId: 'PG-025', fullName: 'INOKA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-026', fullName: 'LALANI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-027', fullName: 'IRESH', designation: 'Pattern Cutter', department: 'Cutting' },
  { employeeId: 'PG-028', fullName: 'DINUKA', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-029', fullName: 'MINON NILANTHI', designation: 'Helper', department: 'Sewing' },
  { employeeId: 'PG-030', fullName: 'ROSHANA', designation: 'Helper', department: 'Sewing' },
  { employeeId: 'PG-031', fullName: 'NIPUNA DULMINA', designation: 'Printing Section', department: 'Printing' },
  { employeeId: 'PG-032', fullName: 'HASITHA DULMINA', designation: 'Printing Section', department: 'Printing' },
  { employeeId: 'PG-033', fullName: 'W.A NILANI', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-034', fullName: 'KUMARI DISSANAYAKE', designation: 'Sewing Machine Operator', department: 'Sewing' },
  { employeeId: 'PG-035', fullName: 'NISSANSALA', designation: 'Helper', department: 'Sewing' },
];

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pathumi_attendance';
  await mongoose.connect(uri);
  console.log(`Connected to ${uri}`);

  let inserted = 0;
  let updated = 0;

  for (const emp of EMPLOYEES) {
    const existing = await Employee.findOne({ employeeId: emp.employeeId });
    if (existing) {
      existing.fullName = emp.fullName;
      existing.designation = emp.designation;
      existing.department = emp.department;
      await existing.save();
      updated += 1;
    } else {
      await Employee.create({
        ...emp,
        joinedDate: '2026-11-24',
        status: 'ACTIVE',
      });
      inserted += 1;
    }
  }

  console.log(`Seed complete: ${inserted} inserted, ${updated} updated (Total: ${EMPLOYEES.length}).`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
