import { Router } from "express";
import { body } from "express-validator";
import mainController from "../controllers/mainController.js";
import passport from "passport";
import multer from "multer";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB maximum
});

const router = Router();

function requireAuthentication(req, res, next) {
  if (req.isAuthenticated()) return next();
  return res.redirect("/login");
}

// GET / homepage
router.get("/", mainController.showHome);

// Public routes: possession of the UUID share link grants access until expiry.
router.get("/share/:shareId", mainController.showSharedFolderGet);
router.get("/share/:shareId/files/:fileId/download", mainController.downloadSharedFile);

// GET / dashboard page in logged-in state
router.get("/dashboard", requireAuthentication, mainController.getFoldersByOwner);

// GET / sign up form view
router.get("/register", mainController.signUpFormGet);

// POST / sign up process
router.post(
  "/register",
  [
    body("firstName")
      .trim()
      .notEmpty()
      .withMessage("Enter your first name.")
      .isLength({ max: 50 })
      .withMessage("First name must be 50 characters or fewer."),
    body("lastName")
      .trim()
      .notEmpty()
      .withMessage("Enter your last name.")
      .isLength({ max: 50 })
      .withMessage("Last name must be 50 characters or fewer."),
    body("username")
      .trim()
      .isLength({ min: 3, max: 30 })
      .withMessage("Username must be between 3 and 30 characters.")
      .matches(/^[a-zA-Z0-9_]+$/)
      .withMessage("Username can only contain letters, numbers, and underscores."),
    body("password")
      .isLength({ min: 8 })
      .withMessage("Password must be at least 8 characters long."),
  ],
  mainController.signUpFormPost,
);

// POST / handle logout
router.post("/logout", mainController.logOut);

// GET / login view 
router.get("/login", mainController.loginFormGet);

// POST / login submission action - passport.authenticate is a middleware same as signupValidation here which belongs before controller shift
router.post(
  "/login",
  passport.authenticate("local", {
    successRedirect: "/dashboard",
    failureRedirect: "/login?error=invalid-credentials",
  })
);

// POST / upload file from dashboard 
router.post(
  "/upload",
  requireAuthentication,
  upload.single("file"),
  mainController.uploadFilePost,
);

// POST / Upload a file into a specific folder
router.post(
  "/folders/:id/files",
  requireAuthentication,
  upload.single("file"),
  mainController.uploadFileToFolderPost,
);

// GET / download an owned file
router.get("/files/:id/download", requireAuthentication, mainController.downloadFile);

// POST / delete an owned file from Recent files
router.post("/files/:id/delete", requireAuthentication, mainController.deleteFilePost);

// POST / delete an owned file from its folder
router.post("/folders/:folderId/files/:id/delete", requireAuthentication, mainController.deleteFilePost);

// POST / create Folder
router.post("/folders", requireAuthentication, mainController.createFolderPost);

// POST / create an expiring public share link for an owned folder
router.post("/folders/:id/share", requireAuthentication, mainController.createFolderSharePost);

// POST / edit folder
router.post("/folders/:id", requireAuthentication, mainController.updateFolder);

// POST / delete folder
router.post("/folders/:id/delete", requireAuthentication, mainController.deleteFolder);

// GET / display folder page
router.get("/folders/:id", requireAuthentication, mainController.showFolderPageGet);




export default router;
