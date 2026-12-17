import { Redirect } from "expo-router";

/** Sign in now lives on the splash (one screen over one video); this route
 * stays for links that still point here, such as after a password reset. */
export default function LoginRedirect() {
  return <Redirect href={{ pathname: "/", params: { signin: "1" } }} />;
}
