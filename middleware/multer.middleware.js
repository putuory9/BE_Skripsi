import multer from "multer"

const fileFilter= (req, file, cb)=> {
    const acceptFileTypes = [ 'image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype);
    if (!acceptFileTypes) return cb(new Error('Hanya gambar dengan format jpeg/png/jpg'));
    cb(null, true)
}

export const imageUpload = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: {fileSize: 5 * 1024 * 1024}
}).single("gambar");


