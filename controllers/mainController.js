import { createFile, createFolder, createFolderShare, deleteFileFromDB, deleteFolderFromDB, getFileByIdAndOwner, getFoldersFromDB, getRecentFilesByOwner, getValidFolderShare, insertNewUser, renameFolder, getFolderWithFiles } from "../models/queries.js";
import bcrypt from "bcrypt";
import { validationResult } from "express-validator";
import {
  createSignedDownloadUrl,
  removeStoredFile,
  uploadFileToStorage,
} from "../lib/supabaseStorage.js";

// show homepage
async function showHome(req, res) {
  if (req.isAuthenticated()) {
    return res.redirect("/dashboard");
  }

  res.render("home");
}

async function showDashboard(req, res) {
  res.render("dashboard");
}

// show sign up page
async function signUpFormGet(req, res) {
  res.render("sign-up", { errors: [], formData: {} });
}

// handle sign up process
async function signUpFormPost(req, res, next) {
  const { firstName, lastName, username, password } = req.body;
  const validationErrors = validationResult(req);

  if (!validationErrors.isEmpty()) {
    return res.status(422).render("sign-up", {
      errors: validationErrors.array(),
      formData: { firstName, lastName, username },
    });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await insertNewUser(
      firstName,
      lastName,
      username,
      hashedPassword,
    );

    req.login(newUser, (loginError) => {
      if (loginError) return next(loginError);
      return res.redirect("/dashboard");
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).render("sign-up", {
        errors: [{ msg: "That username is already taken." }],
        formData: { firstName, lastName, username },
      });
    }

    return next(error);
  }
}

// log out process
function logOut(req, res, next) {
  req.logout((error) => {
    if (error) return next(error);
    return res.redirect("/");
  });
}

// login form view
function loginFormGet(req, res) {
  const errorMessage =
    req.query.error === "invalid-credentials"
      ? "Username or password is incorrect."
      : undefined;
  res.render("login-form", { errorMessage });
}

// file upload feature
async function uploadFilePost(req, res, next) {
  if (!req.file) {
    return res.status(400).send("Please choose a file to upload.");
  }

  let storedFile;
  try {
    storedFile = await uploadFileToStorage(req.file, req.user.id);
    await createFile({
      name: req.file.originalname,
      originalName: req.file.originalname,
      storageKey: storedFile.storageKey,
      fileUrl: storedFile.fileUrl,
      mimeType: req.file.mimetype,
      size: req.file.size,
      ownerId: req.user.id,
      folderId: null,
    });

    return res.redirect("/dashboard");
  } catch (error) {
    if (storedFile) {
      await removeStoredFile(storedFile.storageKey).catch((cleanupError) => {
        console.error("Could not remove an untracked Supabase upload:", cleanupError);
      });
    }
    return next(error);
  }
}

// Save uploaded file metadata and associate the file with the requested folder
async function uploadFileToFolderPost(req, res, next) {
  const folderId = Number(req.params.id);

  if (!Number.isInteger(folderId) || folderId <= 0) {
    return res.status(400).send("Invalid folder ID.");
  }

  if (!req.file) {
    return res.status(400).send("Please choose a file to upload.");
  }

  let storedFile;
  try {
    const folder = await getFolderWithFiles(folderId, req.user.id);

    if (!folder) {
      return res.status(404).send("Folder not found.");
    }

    storedFile = await uploadFileToStorage(req.file, req.user.id);
    await createFile({
      name: req.file.originalname,
      originalName: req.file.originalname,
      storageKey: storedFile.storageKey,
      fileUrl: storedFile.fileUrl,
      mimeType: req.file.mimetype,
      size: req.file.size,
      ownerId: req.user.id,
      folderId,
    });

    return res.redirect(`/folders/${folderId}`);
  } catch (error) {
    if (storedFile) {
      await removeStoredFile(storedFile.storageKey).catch((cleanupError) => {
        console.error("Could not remove an untracked Supabase upload:", cleanupError);
      });
    }
    return next(error);
  }
}

// Download a file only if it belongs to the signed-in user
async function downloadFile(req, res, next) {
  const fileId = Number(req.params.id);

  if (!Number.isInteger(fileId) || fileId <= 0) {
    return res.status(400).send("Invalid file ID.");
  }

  try {
    const file = await getFileByIdAndOwner(fileId, req.user.id);

    if (!file) {
      return res.status(404).send("File not found.");
    }

    if (!file.fileUrl) {
      return res.status(410).send("This file was uploaded before cloud storage was configured.");
    }

    const signedUrl = await createSignedDownloadUrl(file.storageKey, file.originalName);
    return res.redirect(signedUrl);
  } catch (error) {
    return next(error);
  }
}

// Delete only a file owned by the signed-in user, including its Supabase object.
async function deleteFilePost(req, res, next) {
  const fileId = Number(req.params.id);
  const folderId = req.params.folderId === undefined ? null : Number(req.params.folderId);

  if (!Number.isInteger(fileId) || fileId <= 0) {
    return res.status(400).send("Invalid file ID.");
  }

  if (folderId !== null && (!Number.isInteger(folderId) || folderId <= 0)) {
    return res.status(400).send("Invalid folder ID.");
  }

  try {
    const file = await getFileByIdAndOwner(fileId, req.user.id);

    if (!file || (folderId !== null && file.folderId !== folderId)) {
      return res.status(404).send("File not found.");
    }

    await removeStoredFile(file.storageKey);
    const result = await deleteFileFromDB(file.id, req.user.id);

    if (result.count === 0) {
      return res.status(404).send("File not found.");
    }

    return res.redirect(folderId === null ? "/dashboard" : `/folders/${folderId}`);
  } catch (error) {
    return next(error);
  }
}

// create Folder logic
async function createFolderPost(req, res, next) {
  const { name } = req.body;
  const folderName = typeof name === "string" ? name.trim() : "";

  if (!folderName) {
    return res.status(400).send("Folder name is required.");
  }

  try {
    await createFolder(folderName, req.user.id);
    return res.redirect("/dashboard");
  } catch (error) {
    return next(error);
  }
}

// display folders in dashboard
async function getFoldersByOwner(req, res, next) {
  try {
    const [folders, recentFiles] = await Promise.all([
      getFoldersFromDB(req.user.id),
      getRecentFilesByOwner(req.user.id),
    ]);
    return res.render("dashboard", { folders, recentFiles });
  } catch (error) {
    return next(error);
  }
}

// Create a time-limited public link for a folder and its nested contents.
async function createFolderSharePost(req, res, next) {
  const folderId = Number(req.params.id);
  const durationDays = Number(req.body.durationDays);

  if (!Number.isInteger(folderId) || folderId <= 0) {
    return res.status(400).send("Invalid folder ID.");
  }

  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) {
    return res.status(400).send("Share duration must be between 1 and 365 days.");
  }

  try {
    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);
    const share = await createFolderShare(folderId, req.user.id, expiresAt);

    if (!share) return res.status(404).send("Folder not found.");

    const appBaseUrl = process.env.APP_BASE_URL?.replace(/\/$/, "");
    const origin = appBaseUrl || `${req.protocol}://${req.get("host")}`;
    const shareUrl = `${origin}/share/${share.id}`;
    const [folders, recentFiles] = await Promise.all([
      getFoldersFromDB(req.user.id),
      getRecentFilesByOwner(req.user.id),
    ]);

    return res.render("dashboard", {
      folders,
      recentFiles,
      shareUrl,
      shareExpiresAt: share.expiresAt,
    });
  } catch (error) {
    return next(error);
  }
}

// Public share page: the UUID itself grants access until the expiry time.
async function showSharedFolderGet(req, res, next) {
  try {
    const share = await getValidFolderShare(req.params.shareId);

    if (!share?.folder) {
      return res.status(404).render("share-not-found");
    }

    return res.render("sharedFolder", { share });
  } catch (error) {
    return next(error);
  }
}

// Download a file only if it appears in the active shared folder tree.
async function downloadSharedFile(req, res, next) {
  const fileId = Number(req.params.fileId);

  if (!Number.isInteger(fileId) || fileId <= 0) {
    return res.status(400).send("Invalid file ID.");
  }

  try {
    const share = await getValidFolderShare(req.params.shareId);

    if (!share?.folder) {
      return res.status(404).send("This share link has expired or does not exist.");
    }

    function findFile(folder) {
      const file = folder.files.find((item) => item.id === fileId);
      if (file) return file;
      for (const child of folder.children) {
        const nestedFile = findFile(child);
        if (nestedFile) return nestedFile;
      }
      return null;
    }

    const file = findFile(share.folder);
    if (!file) return res.status(404).send("File not found in this shared folder.");

    if (!file.fileUrl) {
      return res.status(410).send("This file was uploaded before cloud storage was configured.");
    }

    const signedUrl = await createSignedDownloadUrl(file.storageKey, file.originalName);
    return res.redirect(signedUrl);
  } catch (error) {
    return next(error);
  }
}

// update folder name
async function updateFolder(req, res, next) {
  const folderName =
    typeof req.body.name === "string" ? req.body.name.trim() : "";
  const folderId = Number(req.params.id);

  if (!folderName) {
    return res.status(400).send("Folder name is required.");
  }

  if (!Number.isInteger(folderId) || folderId <= 0) {
    return res.status(400).send("Invalid folder ID.");
  }

  try {
    const result = await renameFolder(folderId, req.user.id, folderName);

    if (result.count === 0) {
      return res.status(404).send("Folder not found.");
    }

    return res.redirect("/dashboard");
  } catch (error) {
    return next(error);
  }
}

// delete folder logic 
async function deleteFolder(req, res, next) {
  const folderId = Number(req.params.id);

  if (!Number.isInteger(folderId) || folderId <= 0) {
    return res.status(400).send("Invalid folder ID.");
  }
  
  try {
    const result = await deleteFolderFromDB(folderId, req.user.id);

    if (result.count === 0) {
      return res.status(404).send("Folder not found.");
    }

    return res.redirect("/dashboard");
  } catch (error) {
    return next(error);
  }
}

// show Folder detail page logic
async function showFolderPageGet(req, res, next) {
  const folderId = Number(req.params.id);

  if (!Number.isInteger(folderId) || folderId <= 0) {
    return res.status(400).send("Invalid folder ID.");
  }

  try {
    const folder = await getFolderWithFiles(folderId, req.user.id);

    if (!folder) {
      return res.status(404).send("Folder not found.");
    }

    return res.render("folderPage", { folder });
  } catch (error) {
    return next(error);
  }
}



export default { 
    showHome, 
    showDashboard,
    signUpFormGet, 
    signUpFormPost, 
    logOut, 
    loginFormGet,
    uploadFilePost,
    uploadFileToFolderPost,
    downloadFile,
    deleteFilePost,
    createFolderPost,
    getFoldersByOwner,
    createFolderSharePost,
    showSharedFolderGet,
    downloadSharedFile,
    updateFolder,
    deleteFolder,
    showFolderPageGet };
