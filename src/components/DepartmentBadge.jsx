import { departmentIdFor } from "../constants/departments";
import { courseColorFor } from "../constants/courses";
import { Pill } from "./WorkspaceUI";

function DepartmentBadge({ value, className = "" }) {
  const departmentId = departmentIdFor(value);
  const courseColor = courseColorFor(value);
  const label = String(value || "").trim();

  return (
    <Pill
      tone="course"
      className={`department-badge ${className}`.trim()}
      data-department={departmentId || "unknown"}
      data-course-color={courseColor || undefined}
    >
      {label || "—"}
    </Pill>
  );
}

export default DepartmentBadge;
