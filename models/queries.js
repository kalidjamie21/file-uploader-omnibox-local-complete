import prisma from "../lib/prisma.js";

async function insertNewUser(firstName, lastName, username, password) {
  return prisma.user.create({
    data: {
      firstName,
      lastName,
      username,
      password,
    },
  });
}

async function createFolder(name, ownerId, parentId = null) {
  return prisma.folder.create({
    data: {
      name,
      ownerId,
      parentId,
    },
  });
}

// pull all folders data
async function getFoldersFromDB(ownerId) {
  return await prisma.folder.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc"},
  });
}

// edit folder details
async function renameFolder(folderId, ownerId, name) {
  return prisma.folder.updateMany({
    where: {
      id: folderId,
      ownerId,
    },
    data: {
      name,
    },
  });
}

// delete folder
async function deleteFolderFromDB(folderId, ownerId) {
  return prisma.folder.deleteMany({
    where: {
      id: folderId,
      ownerId,
    },
  });
}

// get folder files from DB
async function getFolderWithFiles(folderId, ownerId) {
  return prisma.folder.findFirst({
    where: {
      id: folderId,
      ownerId,
    },
    include: {
      files: {
        where: { ownerId },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

async function createFile({ name, originalName, storageKey, fileUrl, mimeType, size, ownerId, folderId }) {
  return prisma.file.create({
    data: {
      name,
      originalName,
      storageKey,
      fileUrl,
      mimeType,
      size,
      ownerId,
      folderId,
    },
  });
}

async function getFileByIdAndOwner(fileId, ownerId) {
  return prisma.file.findFirst({
    where: {
      id: fileId,
      ownerId,
    },
  });
}

async function deleteFileFromDB(fileId, ownerId) {
  return prisma.file.deleteMany({
    where: {
      id: fileId,
      ownerId,
    },
  });
}

async function getRecentFilesByOwner(ownerId, limit = 8) {
  return prisma.file.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      folder: {
        select: { id: true, name: true },
      },
    },
  });
}

// Create a share only when the requested folder belongs to this user.
async function createFolderShare(folderId, ownerId, expiresAt) {
  return prisma.$transaction(async (tx) => {
    const folder = await tx.folder.findFirst({
      where: { id: folderId, ownerId },
      select: { id: true },
    });

    if (!folder) return null;

    return tx.folderShare.create({
      data: { folderId: folder.id, expiresAt },
    });
  });
}

// Look up an active share and build the folder tree beneath its shared folder.
async function getValidFolderShare(shareId, now = new Date()) {
  const share = await prisma.folderShare.findFirst({
    where: { id: shareId, expiresAt: { gt: now } },
    select: {
      id: true,
      expiresAt: true,
      folder: { select: { id: true, name: true, ownerId: true } },
    },
  });

  if (!share) return null;

  const folders = await prisma.folder.findMany({
    where: { ownerId: share.folder.ownerId },
    orderBy: { name: "asc" },
    include: {
      files: { orderBy: { createdAt: "desc" } },
    },
  });

  const foldersByParent = new Map();
  for (const folder of folders) {
    const siblings = foldersByParent.get(folder.parentId) ?? [];
    siblings.push(folder);
    foldersByParent.set(folder.parentId, siblings);
  }

  function buildFolderTree(folderId) {
    const folder = folders.find((item) => item.id === folderId);
    if (!folder) return null;

    return {
      id: folder.id,
      name: folder.name,
      files: folder.files,
      children: (foldersByParent.get(folder.id) ?? [])
        .map((child) => buildFolderTree(child.id))
        .filter(Boolean),
    };
  }

  return { id: share.id, expiresAt: share.expiresAt, folder: buildFolderTree(share.folder.id) };
}


export { insertNewUser,
         createFolder,
         getFoldersFromDB,
         renameFolder,
         deleteFolderFromDB,
         getFolderWithFiles,
         createFile,
         getFileByIdAndOwner,
         deleteFileFromDB,
         getRecentFilesByOwner,
         createFolderShare,
         getValidFolderShare,
 };
