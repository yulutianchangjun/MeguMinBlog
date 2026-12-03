package blog.demo.common.dto;

/** 上传目录里的一个文件 */
public record FileView(
        String name,
        long size,
        String url,
        /** image / audio / other */
        String kind,
        String modifiedAt) {
}
