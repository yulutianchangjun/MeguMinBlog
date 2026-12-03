package blog.demo.system.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import blog.demo.common.dto.FileView;
import blog.demo.common.exception.BizException;
import blog.demo.framework.config.AppProperties;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * 上传目录（图片 / 音频）的浏览、打包导出与删除。
 * 只处理 uploadDir 下的直接子文件，所有路径都做前缀校验，防止目录穿越。
 */
@Service
@RequiredArgsConstructor
public class FileService {

    private static final Set<String> IMAGE_EXT = Set.of("jpg", "jpeg", "png", "webp", "gif", "avif");
    private static final Set<String> AUDIO_EXT = Set.of("mp3", "flac", "wav", "ogg", "m4a", "aac");

    private final AppProperties props;

    public List<FileView> list() {
        Path dir = uploadDir();
        if (!Files.isDirectory(dir)) {
            return List.of();
        }
        try (Stream<Path> stream = Files.list(dir)) {
            return stream.filter(Files::isRegularFile)
                    .map(this::toView)
                    .sorted(Comparator.comparing(FileView::modifiedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                    .toList();
        } catch (IOException ex) {
            throw new BizException(500, "读取文件列表失败");
        }
    }

    /** 逐个写入 zip，避免把整个目录读进内存（服务器只有 1.6G） */
    public void writeZip(OutputStream out) {
        Path dir = uploadDir();
        try (ZipOutputStream zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
            if (Files.isDirectory(dir)) {
                try (Stream<Path> stream = Files.list(dir)) {
                    for (Path file : stream.filter(Files::isRegularFile).sorted().toList()) {
                        zip.putNextEntry(new ZipEntry(file.getFileName().toString()));
                        Files.copy(file, zip);
                        zip.closeEntry();
                    }
                }
            }
        } catch (IOException ex) {
            throw new BizException(500, "导出失败，请稍后重试");
        }
    }

    public void delete(String name) {
        if (name == null || name.isBlank() || name.contains("/") || name.contains("\\") || name.contains("..")) {
            throw new BizException("文件名不合法");
        }
        Path dir = uploadDir();
        Path target = dir.resolve(name).normalize();
        if (!target.startsWith(dir)) {
            throw new BizException("文件名不合法");
        }
        try {
            if (!Files.deleteIfExists(target)) {
                throw BizException.notFound("文件不存在或已被删除");
            }
        } catch (IOException ex) {
            throw new BizException(500, "删除失败，请稍后重试");
        }
    }

    private FileView toView(Path file) {
        String name = file.getFileName().toString();
        int dot = name.lastIndexOf('.');
        String ext = dot >= 0 ? name.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
        String kind = IMAGE_EXT.contains(ext) ? "image" : AUDIO_EXT.contains(ext) ? "audio" : "other";

        long size = 0;
        String modified = null;
        try {
            size = Files.size(file);
            modified = LocalDateTime.ofInstant(
                    Files.getLastModifiedTime(file).toInstant(), ZoneId.systemDefault()).toString();
        } catch (IOException ignored) {
            // 文件正在被替换时读不到元信息，展示 0 即可
        }

        String prefix = props.getUploadUrlPrefix().endsWith("/")
                ? props.getUploadUrlPrefix() : props.getUploadUrlPrefix() + "/";
        return new FileView(name, size, prefix + name, kind, modified);
    }

    private Path uploadDir() {
        return Paths.get(props.getUploadDir()).toAbsolutePath().normalize();
    }
}
