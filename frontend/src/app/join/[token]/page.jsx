import { redirect } from "next/navigation";

// Older course-wise links now open the common form.
export default function Page() {
  redirect("/join");
}
