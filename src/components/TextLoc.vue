<template>
    <span>{{loc[item]}}</span>
</template>

<script>
export default {
    props: {
        loc: { //座標顯示值, 由外部就地改值
            type: Object,
            required: true,
        },
        item: { //'lng'或'lat'
            type: String,
            required: true,
        },
    },
}
</script>
