import { departmentIdFor } from "./departments";

export const COURSES = [
  "Bachelor of Science in Information Technology",
  "Bachelor of Science in Hospitality Management",
  "Bachelor of Science in Business Administration Major in Financial Management",
  "Bachelor of Science in Business Administration Major in Marketing Management",
  "Bachelor of Science in Secondary Education",
  "Bachelor of Science in Elementary Education",
];

const COURSE_COLOR_BY_DEPARTMENT = {
  BSIT: "gray",
  BSHM: "orange",
  BSBA: "yellow",
  BSED: "blue",
  BEED: "blue",
};

export function courseColorFor(course) {
  return COURSE_COLOR_BY_DEPARTMENT[departmentIdFor(course)] || "";
}

export const isApprovedCourse = (course) => COURSES.includes(course);
